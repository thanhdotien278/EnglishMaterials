import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import { and, eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { getDb } from '@/db';
import * as schema from '@/db/schema';
import { account, classes, classEnrollments, user } from '@/db/schema';
import {
  deriveRosterPlaceholderEmail,
  MAX_ROSTER_IMPORT_ROWS,
  ROSTER_EMAIL_DOMAIN,
  type RosterCredentialRow,
  type ValidRosterRow,
} from './roster-csv';
import { extractPgError } from './validation';

const TEMP_PASSWORD_UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const TEMP_PASSWORD_LOWER = 'abcdefghijkmnpqrstuvwxyz';
const TEMP_PASSWORD_DIGITS = '23456789';
const TEMP_PASSWORD_ALL = `${TEMP_PASSWORD_UPPER}${TEMP_PASSWORD_LOWER}${TEMP_PASSWORD_DIGITS}`;
const HASH_BATCH_SIZE = 8;

export interface RosterImportSummary {
  classId: string;
  classCode: string;
  className: string;
  totalRows: number;
  createdCount: number;
  linkedCount: number;
  alreadyEnrolledCount: number;
  credentials: RosterCredentialRow[];
}

export type RosterImportResult =
  | { ok: true; data: RosterImportSummary }
  | {
      ok: false;
      status: 400 | 404 | 409 | 503;
      code:
        | 'VALIDATION_ERROR'
        | 'CLASS_NOT_FOUND'
        | 'USER_ROLE_CONFLICT'
        | 'EMAIL_USERNAME_MISMATCH'
        | 'CONFLICT'
        | 'DATABASE_UNAVAILABLE';
      rowNumber?: number;
      username?: string;
    };

export type RosterImportDb = Pick<
  NodePgDatabase<typeof schema>,
  'select' | 'transaction'
>;

class RosterImportConflictError extends Error {
  readonly code:
    | 'CLASS_NOT_FOUND'
    | 'USER_ROLE_CONFLICT'
    | 'EMAIL_USERNAME_MISMATCH';
  readonly status: 404 | 409;
  readonly rowNumber?: number;
  readonly username?: string;

  constructor(
    code: 'CLASS_NOT_FOUND' | 'USER_ROLE_CONFLICT' | 'EMAIL_USERNAME_MISMATCH',
    status: 404 | 409,
    rowNumber?: number,
    username?: string,
  ) {
    super(code);
    this.name = 'RosterImportConflictError';
    this.code = code;
    this.status = status;
    this.rowNumber = rowNumber;
    this.username = username;
  }
}

/**
 * Generates an unambiguous alphanumeric temporary password (>= 8 chars) using crypto.randomInt.
 */
export function generateTemporaryPassword(length = 12): string {
  const safeLength = Math.max(8, Math.floor(length));
  const chars: string[] = [
    TEMP_PASSWORD_UPPER[randomInt(TEMP_PASSWORD_UPPER.length)],
    TEMP_PASSWORD_LOWER[randomInt(TEMP_PASSWORD_LOWER.length)],
    TEMP_PASSWORD_DIGITS[randomInt(TEMP_PASSWORD_DIGITS.length)],
  ];

  for (let i = chars.length; i < safeLength; i += 1) {
    chars.push(TEMP_PASSWORD_ALL[randomInt(TEMP_PASSWORD_ALL.length)]);
  }

  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}

async function prepareCredentialsForNewUsers(
  db: RosterImportDb,
  rows: readonly ValidRosterRow[],
  generatePasswordFn: () => string,
  hashPasswordFn: (password: string) => Promise<string>,
): Promise<{
  preparedByUsername: Map<
    string,
    { tempPassword: string; passwordHash: string }
  >;
}> {
  const usernames = [...new Set(rows.map((row) => row.username))];
  const emails = [
    ...new Set(
      rows
        .map((row) => row.email)
        .filter((value): value is string => value !== null),
    ),
  ];

  const [existingByUsernameRows, existingByEmailRows] = await Promise.all([
    usernames.length > 0
      ? db
          .select({ username: user.username })
          .from(user)
          .where(inArray(user.username, usernames))
      : Promise.resolve([]),
    emails.length > 0
      ? db
          .select({ email: user.email })
          .from(user)
          .where(inArray(user.email, emails))
      : Promise.resolve([]),
  ]);

  const knownUsernames = new Set(
    existingByUsernameRows
      .map((row) => row.username?.toLowerCase())
      .filter((value): value is string => Boolean(value)),
  );
  const knownEmails = new Set(
    existingByEmailRows.map((row) => row.email.toLowerCase()),
  );

  const candidates = rows.filter(
    (row) =>
      !knownUsernames.has(row.username) &&
      (!row.email || !knownEmails.has(row.email)),
  );

  const preparedByUsername = new Map<
    string,
    { tempPassword: string; passwordHash: string }
  >();

  for (let i = 0; i < candidates.length; i += HASH_BATCH_SIZE) {
    const batch = candidates.slice(i, i + HASH_BATCH_SIZE);
    const hashedBatch = await Promise.all(
      batch.map(async (row) => {
        const tempPassword = generatePasswordFn();
        const passwordHash = await hashPasswordFn(tempPassword);
        return { username: row.username, tempPassword, passwordHash };
      }),
    );

    for (const item of hashedBatch) {
      preparedByUsername.set(item.username, {
        tempPassword: item.tempPassword,
        passwordHash: item.passwordHash,
      });
    }
  }

  return { preparedByUsername };
}

/**
 * Idempotently imports validated roster rows into `user`, `account`, and `class_enrollments`.
 * New accounts receive a one-time random temporary password (hashed via Better Auth scrypt)
 * and `mustChangePassword = true`. Existing accounts are never overwritten.
 */
export async function importClassRoster(
  classId: string,
  rows: readonly ValidRosterRow[],
  options: {
    db?: RosterImportDb | null;
    hashPasswordFn?: (password: string) => Promise<string>;
    generatePasswordFn?: () => string;
    now?: Date;
  } = {},
): Promise<RosterImportResult> {
  const trimmedClassId = typeof classId === 'string' ? classId.trim() : '';
  if (!trimmedClassId) {
    return { ok: false, status: 404, code: 'CLASS_NOT_FOUND' };
  }

  if (rows.length === 0 || rows.length > MAX_ROSTER_IMPORT_ROWS) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR' };
  }

  const db = options.db === undefined ? getDb() : options.db;
  if (!db) {
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }

  const hashPasswordFn = options.hashPasswordFn ?? hashPassword;
  const generatePasswordFn =
    options.generatePasswordFn ?? (() => generateTemporaryPassword(12));
  const now = options.now ?? new Date();

  try {
    const targetClassRows = await db
      .select({ id: classes.id, code: classes.code, name: classes.name })
      .from(classes)
      .where(eq(classes.id, trimmedClassId))
      .limit(1);

    if (targetClassRows.length === 0) {
      return { ok: false, status: 404, code: 'CLASS_NOT_FOUND' };
    }

    const { preparedByUsername } = await prepareCredentialsForNewUsers(
      db,
      rows,
      generatePasswordFn,
      hashPasswordFn,
    );

    const summary = await db.transaction(async (tx) => {
      const classRows = await tx
        .select({ id: classes.id, code: classes.code, name: classes.name })
        .from(classes)
        .where(eq(classes.id, trimmedClassId))
        .limit(1);

      const classRow = classRows[0];
      if (!classRow) {
        throw new RosterImportConflictError('CLASS_NOT_FOUND', 404);
      }

      let createdCount = 0;
      let linkedCount = 0;
      let alreadyEnrolledCount = 0;
      const credentials: RosterCredentialRow[] = [];

      for (const row of rows) {
        const existingByUsernameRows = await tx
          .select({ id: user.id, role: user.role })
          .from(user)
          .where(eq(user.username, row.username))
          .limit(1);
        const existingByUsername = existingByUsernameRows[0];

        let existingByEmail: { id: string; role: string } | undefined;
        if (row.email !== null) {
          const emailRows = await tx
            .select({ id: user.id, role: user.role })
            .from(user)
            .where(eq(user.email, row.email))
            .limit(1);
          existingByEmail = emailRows[0];
        }

        if (
          existingByUsername &&
          existingByEmail &&
          existingByUsername.id !== existingByEmail.id
        ) {
          throw new RosterImportConflictError(
            'EMAIL_USERNAME_MISMATCH',
            409,
            row.rowNumber,
            row.username,
          );
        }

        const existingUser = existingByUsername ?? existingByEmail;

        if (existingUser) {
          if (existingUser.role !== 'student') {
            throw new RosterImportConflictError(
              'USER_ROLE_CONFLICT',
              409,
              row.rowNumber,
              row.username,
            );
          }

          const existingEnrollmentRows = await tx
            .select({
              id: classEnrollments.id,
              studentCodeInClass: classEnrollments.studentCodeInClass,
              status: classEnrollments.status,
            })
            .from(classEnrollments)
            .where(
              and(
                eq(classEnrollments.classId, classRow.id),
                eq(classEnrollments.userId, existingUser.id),
              ),
            )
            .limit(1);

          const existingEnrollment = existingEnrollmentRows[0];
          let outcome: RosterCredentialRow['outcome'];

          if (!existingEnrollment) {
            await tx.insert(classEnrollments).values({
              id: randomUUID(),
              classId: classRow.id,
              userId: existingUser.id,
              studentCodeInClass: row.studentCode,
              status: 'active',
              joinedAt: now,
            });
            linkedCount += 1;
            outcome = 'linked';
          } else if (existingEnrollment.status === 'dropped') {
            await tx
              .update(classEnrollments)
              .set({
                status: 'active',
                studentCodeInClass: row.studentCode,
                joinedAt: now,
              })
              .where(eq(classEnrollments.id, existingEnrollment.id));
            linkedCount += 1;
            outcome = 'linked';
          } else {
            if (existingEnrollment.studentCodeInClass !== row.studentCode) {
              await tx
                .update(classEnrollments)
                .set({ studentCodeInClass: row.studentCode })
                .where(eq(classEnrollments.id, existingEnrollment.id));
            }
            alreadyEnrolledCount += 1;
            outcome = 'already_enrolled';
          }

          credentials.push({
            rowNumber: row.rowNumber,
            fullName: row.fullName,
            studentCode: row.studentCode,
            username: row.username,
            email: row.email,
            tempPassword: null,
            outcome,
          });
          continue;
        }

        let targetEmail =
          row.email ?? deriveRosterPlaceholderEmail(row.username);

        if (row.email === null) {
          const placeholderCollision = await tx
            .select({ id: user.id })
            .from(user)
            .where(eq(user.email, targetEmail))
            .limit(1);
          if (placeholderCollision.length > 0) {
            targetEmail = `${row.username}.${randomBytes(3).toString('hex')}@${ROSTER_EMAIL_DOMAIN}`;
          }
        }

        let prepared = preparedByUsername.get(row.username);
        if (!prepared) {
          const tempPassword = generatePasswordFn();
          const passwordHash = await hashPasswordFn(tempPassword);
          prepared = { tempPassword, passwordHash };
        }

        const newUserId = randomUUID();
        await tx.insert(user).values({
          id: newUserId,
          name: row.fullName,
          email: targetEmail,
          emailVerified: false,
          image: null,
          username: row.username,
          displayUsername: row.displayUsername,
          role: 'student',
          studentCode: row.studentCode,
          preferredLang: 'vi',
          mustChangePassword: true,
          createdAt: now,
          updatedAt: now,
        });

        await tx.insert(account).values({
          id: randomUUID(),
          accountId: newUserId,
          providerId: 'credential',
          userId: newUserId,
          password: prepared.passwordHash,
          createdAt: now,
          updatedAt: now,
        });

        await tx.insert(classEnrollments).values({
          id: randomUUID(),
          classId: classRow.id,
          userId: newUserId,
          studentCodeInClass: row.studentCode,
          status: 'active',
          joinedAt: now,
        });

        createdCount += 1;
        credentials.push({
          rowNumber: row.rowNumber,
          fullName: row.fullName,
          studentCode: row.studentCode,
          username: row.username,
          email: row.email,
          tempPassword: prepared.tempPassword,
          outcome: 'created',
        });
      }

      return {
        classId: classRow.id,
        classCode: classRow.code,
        className: classRow.name,
        totalRows: rows.length,
        createdCount,
        linkedCount,
        alreadyEnrolledCount,
        credentials,
      };
    });

    return { ok: true, data: summary };
  } catch (error) {
    if (error instanceof RosterImportConflictError) {
      return {
        ok: false,
        status: error.status,
        code: error.code,
        rowNumber: error.rowNumber,
        username: error.username,
      };
    }

    const pgDetails = extractPgError(error);
    if (pgDetails.code === '23505') {
      return { ok: false, status: 409, code: 'CONFLICT' };
    }

    console.error('[roster-import] Failed to import class roster:', error);
    return { ok: false, status: 503, code: 'DATABASE_UNAVAILABLE' };
  }
}
