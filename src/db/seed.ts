import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { hashPassword } from 'better-auth/crypto';
import { and, eq, ilike } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { getDb, getPool } from '@/db';
import * as schema from '@/db/schema';
import { account, courses, lessons, rubrics, user } from '@/db/schema';
import { CANONICAL_COURSES } from '@/lib/courses/catalog';
import {
  buildLegacyResourceUrl,
  LEGACY_RESOURCES,
} from '@/lib/courses/legacy-resources';
import { CANONICAL_RUBRICS } from '@/lib/grading/rubrics-catalog';
import {
  isPlaceholderLegacyUrl,
  normalizeLessonSlug,
} from '@/lib/lessons/validation';
import { seedPracticeAssignments } from '@/lib/writing/practice-service';

export async function seedCourses(
  db: Pick<NodePgDatabase<typeof schema>, 'transaction'>,
): Promise<number> {
  const now = new Date();

  await db.transaction(async (tx) => {
    for (const course of CANONICAL_COURSES) {
      await tx
        .insert(courses)
        .values({
          id: course.id,
          slug: course.slug,
          titleVi: course.titleVi,
          titleEn: course.titleEn,
          level: course.level,
          isPublic: course.isPublic,
          sortOrder: course.sortOrder,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: courses.slug,
          set: {
            titleVi: course.titleVi,
            titleEn: course.titleEn,
            level: course.level,
            isPublic: course.isPublic,
            sortOrder: course.sortOrder,
            updatedAt: now,
          },
        });
    }
  });

  return CANONICAL_COURSES.length;
}

export async function seedRubrics(
  db: Pick<NodePgDatabase<typeof schema>, 'transaction'>,
): Promise<number> {
  const now = new Date();

  await db.transaction(async (tx) => {
    for (const rubric of CANONICAL_RUBRICS) {
      const criteria = rubric.criteria.map((criterion) => ({ ...criterion }));
      const errorCodes = rubric.errorCodes.map((errorCode) => ({
        ...errorCode,
      }));

      await tx
        .insert(rubrics)
        .values({
          id: rubric.id,
          code: rubric.code,
          title: rubric.title,
          maxScore: rubric.maxScore,
          criteria,
          errorCodes,
          aiSystemPrompt: rubric.aiSystemPrompt,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: rubrics.code,
          set: {
            title: rubric.title,
            maxScore: rubric.maxScore,
            criteria,
            errorCodes,
            aiSystemPrompt: rubric.aiSystemPrompt,
            updatedAt: now,
          },
        });
    }
  });

  return CANONICAL_RUBRICS.length;
}

export async function seedDatabase(
  db: Pick<NodePgDatabase<typeof schema>, 'transaction'>,
): Promise<{ coursesCount: number; rubricsCount: number }> {
  const coursesCount = await seedCourses(db);
  const rubricsCount = await seedRubrics(db);
  return { coursesCount, rubricsCount };
}

export const INTERNAL_RESOURCE_URL_BY_ID: Readonly<Record<string, string>> = {
  'vstep-writing': '/writing/guides/vstep-writing',
  'academic-writing-handbook': '/writing/guides/academic-writing-handbook',
  'academic-writing-step-by-step': '/writing/guides/sentences-and-paragraphs',
  'academic-writing-paragraph-types': '/writing/guides/nine-paragraph-types',
  'academic-writing-essay-step-by-step': '/writing/guides/essays-step-by-step',
  'writing-practice-vstep-t1': '/writing/practice/practice-vstep-task1',
  'writing-practice-sentence': '/writing/practice/practice-sentence',
  'writing-practice-paragraph': '/writing/practice/practice-paragraph',
  'writing-practice-essay': '/writing/practice/practice-essay',
  'writing-practice-life-dh': '/writing/practice/practice-life-pre-hp',
};

export async function seedLessons(
  db: Pick<NodePgDatabase<typeof schema>, 'transaction'>,
): Promise<{ seededCount: number; updatedCount: number }> {
  const now = new Date();
  let seededCount = 0;
  let updatedCount = 0;

  await db.transaction(async (tx) => {
    const courseRows = await tx
      .select({ id: courses.id, slug: courses.slug })
      .from(courses);
    const courseIdBySlug = new Map(courseRows.map((row) => [row.slug, row.id]));

    for (const [index, item] of LEGACY_RESOURCES.entries()) {
      const url =
        INTERNAL_RESOURCE_URL_BY_ID[item.id] ??
        buildLegacyResourceUrl(item.legacySlug);

      const inserted = await tx
        .insert(lessons)
        .values({
          id: item.id,
          courseId:
            courseIdBySlug.get(item.courseSlug) ?? `course-${item.courseSlug}`,
          slug: normalizeLessonSlug(item.legacySlug),
          type: item.type,
          title: item.title,
          description: item.description,
          unit: item.unit ?? null,
          url,
          accessScope: item.isPublic ? 'public' : 'course',
          allowedCourseSlugs: item.allowedCourseSlugs
            ? [...item.allowedCourseSlugs]
            : [],
          sortOrder: index + 1,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing()
        .returning({ id: lessons.id });

      if (inserted.length > 0) {
        seededCount += 1;
      } else if (!url.startsWith('/') && !isPlaceholderLegacyUrl(url)) {
        const updated = await tx
          .update(lessons)
          .set({ url, updatedAt: now })
          .where(
            and(
              eq(lessons.id, item.id),
              ilike(lessons.url, '%resources.example.com%'),
            ),
          )
          .returning({ id: lessons.id });
        if (updated.length > 0) {
          updatedCount += 1;
        }
      }
    }
  });

  return { seededCount, updatedCount };
}

export const DEMO_USER_PASSWORD = 'DemoPass123!';

export const DEMO_USERS = [
  {
    id: 'demo-admin',
    accountId: 'demo-account-admin',
    name: 'Demo Admin',
    email: 'admin.demo@example.com',
    username: 'demo_admin',
    role: 'admin',
    studentCode: null,
  },
  {
    id: 'demo-teacher',
    accountId: 'demo-account-teacher',
    name: 'Demo Teacher',
    email: 'teacher.demo@example.com',
    username: 'demo_teacher',
    role: 'teacher',
    studentCode: null,
  },
  {
    id: 'demo-student',
    accountId: 'demo-account-student',
    name: 'Demo Student',
    email: 'student.demo@example.com',
    username: 'demo_student',
    role: 'student',
    studentCode: 'DEMO-HV01',
  },
] as const;

export function shouldSeedDemoUsers(
  argv: readonly string[] = process.argv.slice(2),
  env: Record<string, string | undefined> = process.env,
): boolean {
  return (
    argv.includes('--with-demo') ||
    env.SEED_DEMO_USERS?.trim().toLowerCase() === 'true'
  );
}

/**
 * Seeds anonymized local-development demo accounts (admin, teacher, student) idempotently.
 * Never overwrites existing users or runs when NODE_ENV === 'production'.
 */
export async function seedDemoUsers(
  db: Pick<NodePgDatabase<typeof schema>, 'transaction'>,
  options?: { nodeEnv?: string },
): Promise<{ createdCount: number; skippedCount: number }> {
  const envName = options?.nodeEnv ?? process.env.NODE_ENV;
  if (envName === 'production') {
    throw new Error(
      'Refusing to seed demo accounts when NODE_ENV is production.',
    );
  }

  const now = new Date();
  const passwordHashes = await Promise.all(
    DEMO_USERS.map(() => hashPassword(DEMO_USER_PASSWORD)),
  );

  let createdCount = 0;
  let skippedCount = 0;

  await db.transaction(async (tx) => {
    for (const [index, demo] of DEMO_USERS.entries()) {
      const inserted = await tx
        .insert(user)
        .values({
          id: demo.id,
          name: demo.name,
          email: demo.email,
          emailVerified: true,
          username: demo.username,
          displayUsername: demo.username,
          role: demo.role,
          studentCode: demo.studentCode,
          preferredLang: 'vi',
          mustChangePassword: false,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing()
        .returning({ id: user.id });

      if (inserted.length === 0) {
        skippedCount += 1;
        continue;
      }

      await tx
        .insert(account)
        .values({
          id: demo.accountId,
          accountId: demo.id,
          providerId: 'credential',
          userId: demo.id,
          password: passwordHashes[index],
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing();

      createdCount += 1;
    }
  });

  return { createdCount, skippedCount };
}

function isExecutedAsCli(): boolean {
  if (typeof process === 'undefined' || !Array.isArray(process.argv)) {
    return false;
  }
  const entry = process.argv[1];
  if (!entry) {
    return false;
  }
  try {
    return import.meta.url === pathToFileURL(realpathSync(entry)).href;
  } catch {
    return import.meta.url === pathToFileURL(entry).href;
  }
}

async function runCli() {
  try {
    process.loadEnvFile?.();
  } catch {}

  const db = getDb();
  if (!db) {
    console.error('DATABASE_URL is not configured; cannot run db:seed.');
    process.exitCode = 1;
    return;
  }

  try {
    const { coursesCount, rubricsCount } = await seedDatabase(db);
    const practiceCount = await seedPracticeAssignments(db);
    const { seededCount: lessonsCount, updatedCount: updatedLessonsCount } =
      await seedLessons(db);
    console.log(
      `Seeded ${coursesCount} canonical courses, ${rubricsCount} canonical rubrics, ${practiceCount} timed practice templates, ${lessonsCount} new lessons, and ${updatedLessonsCount} placeholder URLs updated (idempotent).`,
    );
    if (shouldSeedDemoUsers()) {
      const { createdCount, skippedCount } = await seedDemoUsers(db);
      console.log(
        `Seeded demo users: ${createdCount} created, ${skippedCount} skipped (local development only).`,
      );
    }
  } catch (error) {
    console.error('Failed to seed database:', error);
    process.exitCode = 1;
  } finally {
    await getPool()
      ?.end()
      .catch(() => {});
  }
}

if (isExecutedAsCli()) {
  void runCli();
}
