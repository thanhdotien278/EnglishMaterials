import { z } from 'zod';
import { USERNAME_REGEX } from '@/lib/auth-helpers';
import {
  normalizeStudentCodeInClass,
  STUDENT_CODE_IN_CLASS_REGEX,
} from '@/lib/classes/validation';

export const MAX_ROSTER_CSV_BYTES = 1 * 1024 * 1024;
export const MAX_ROSTER_IMPORT_ROWS = 500;
export const ROSTER_EMAIL_DOMAIN = 'roster.englishmaterials.local';

export type RequiredRosterColumn = 'full_name' | 'student_code' | 'username';
export type RosterColumn = RequiredRosterColumn | 'email';

export type RosterHeaderErrorCode =
  | 'EMPTY_CSV'
  | 'ENCODING_ERROR'
  | 'MALFORMED_CSV'
  | 'MISSING_COLUMNS'
  | 'DUPLICATE_HEADER'
  | 'NO_DATA_ROWS'
  | 'TOO_MANY_ROWS';

export type RosterRowErrorCode =
  | 'MISSING_FULL_NAME'
  | 'INVALID_FULL_NAME'
  | 'MISSING_STUDENT_CODE'
  | 'INVALID_STUDENT_CODE'
  | 'DUPLICATE_STUDENT_CODE'
  | 'MISSING_USERNAME'
  | 'INVALID_USERNAME'
  | 'DUPLICATE_USERNAME'
  | 'INVALID_EMAIL'
  | 'DUPLICATE_EMAIL'
  | 'COLUMN_COUNT_MISMATCH';

export interface ParsedRosterRow {
  rowNumber: number;
  fullName: string;
  studentCode: string;
  username: string;
  displayUsername: string;
  email: string | null;
  valid: boolean;
  errors: RosterRowErrorCode[];
}

export interface ValidRosterRow {
  rowNumber: number;
  fullName: string;
  studentCode: string;
  username: string;
  displayUsername: string;
  email: string | null;
}

export interface RosterCsvParseResult {
  ok: boolean;
  headerError: RosterHeaderErrorCode | null;
  missingColumns: RequiredRosterColumn[];
  rows: ParsedRosterRow[];
  validRows: ValidRosterRow[];
  validCount: number;
  invalidCount: number;
}

export interface RosterCredentialRow {
  rowNumber: number;
  fullName: string;
  studentCode: string;
  username: string;
  email: string | null;
  tempPassword: string | null;
  outcome: 'created' | 'linked' | 'already_enrolled';
}

const REQUIRED_COLUMNS: readonly RequiredRosterColumn[] = [
  'full_name',
  'student_code',
  'username',
];

const HEADER_ALIASES: Record<string, RosterColumn> = {
  full_name: 'full_name',
  fullname: 'full_name',
  name: 'full_name',
  ho_ten: 'full_name',
  ho_va_ten: 'full_name',
  student_code: 'student_code',
  studentcode: 'student_code',
  ma_hv: 'student_code',
  ma_hoc_vien: 'student_code',
  mssv: 'student_code',
  username: 'username',
  user_name: 'username',
  ten_dang_nhap: 'username',
  email: 'email',
  e_mail: 'email',
};

const emailSchema = z.string().email().max(254);

interface CsvRecordEntry {
  rowNumber: number;
  fields: string[];
}

function normalizeHeaderToken(raw: string): string {
  return raw
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function detectDelimiter(text: string): ',' | ';' {
  let commaCount = 0;
  let semicolonCount = 0;
  let inQuotes = false;
  let hasNonWhitespaceOnLine = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '"') {
      hasNonWhitespaceOnLine = true;
      if (inQuotes && text[i + 1] === '"') {
        i += 1;
        continue;
      }
      inQuotes = !inQuotes;
      continue;
    }
    if (!inQuotes && (ch === '\n' || ch === '\r')) {
      if (hasNonWhitespaceOnLine) {
        break;
      }
      continue;
    }
    if (!inQuotes) {
      if (ch !== ' ' && ch !== '\t') {
        hasNonWhitespaceOnLine = true;
      }
      if (ch === ',') {
        commaCount += 1;
      } else if (ch === ';') {
        semicolonCount += 1;
      }
    }
  }

  return commaCount === 0 && semicolonCount >= 2 ? ';' : ',';
}

function parseCsvRecords(rawText: string): {
  ok: boolean;
  records: CsvRecordEntry[];
} {
  const text = rawText.replace(/^\uFEFF/, '');
  if (!text.trim()) {
    return { ok: true, records: [] };
  }

  const delimiter = detectDelimiter(text);
  const records: CsvRecordEntry[] = [];

  let fields: string[] = [];
  let field = '';
  let inQuotes = false;
  let fieldStarted = false;
  let justClosedQuote = false;
  let currentLine = 1;
  let recordStartLine = 1;

  const pushRecord = () => {
    fields.push(field);
    const hasNonEmptyCell = fields.some((cell) => cell.trim().length > 0);
    if (hasNonEmptyCell) {
      records.push({ rowNumber: recordStartLine, fields });
    }
    fields = [];
    field = '';
    fieldStarted = false;
    justClosedQuote = false;
  };

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
          justClosedQuote = true;
        }
      } else {
        if (ch === '\r') {
          if (text[i + 1] === '\n') {
            i += 1;
          }
          currentLine += 1;
          field += '\n';
        } else if (ch === '\n') {
          currentLine += 1;
          field += '\n';
        } else {
          field += ch;
        }
      }
      continue;
    }

    if (justClosedQuote) {
      if (ch === ' ' || ch === '\t') {
        continue;
      }
      if (ch === delimiter) {
        fields.push(field);
        field = '';
        fieldStarted = false;
        justClosedQuote = false;
        continue;
      }
      if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && text[i + 1] === '\n') {
          i += 1;
        }
        pushRecord();
        currentLine += 1;
        recordStartLine = currentLine;
        continue;
      }
      return { ok: false, records: [] };
    }

    if (ch === '"') {
      if (fieldStarted && field.trim().length > 0) {
        return { ok: false, records: [] };
      }
      field = '';
      inQuotes = true;
      fieldStarted = true;
      continue;
    }

    if (ch === delimiter) {
      fields.push(field);
      field = '';
      fieldStarted = false;
      continue;
    }

    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') {
        i += 1;
      }
      pushRecord();
      currentLine += 1;
      recordStartLine = currentLine;
      continue;
    }

    field += ch;
    fieldStarted = true;
  }

  if (inQuotes) {
    return { ok: false, records: [] };
  }

  if (fieldStarted || fields.length > 0) {
    pushRecord();
  }

  return { ok: true, records };
}

function makeHeaderError(
  headerError: RosterHeaderErrorCode,
  missingColumns: RequiredRosterColumn[] = [],
): RosterCsvParseResult {
  return {
    ok: false,
    headerError,
    missingColumns,
    rows: [],
    validRows: [],
    validCount: 0,
    invalidCount: 0,
  };
}

/**
 * Parses and validates a student roster CSV (`full_name`, `student_code`, `username`, optional `email`)
 * for both client-side preview and server-side transactional import.
 */
export function parseRosterCsv(rawText: string): RosterCsvParseResult {
  if (typeof rawText !== 'string' || !rawText.replace(/^\uFEFF/, '').trim()) {
    return makeHeaderError('EMPTY_CSV');
  }
  if (rawText.includes('\uFFFD')) {
    return makeHeaderError('ENCODING_ERROR');
  }

  const parsedRecords = parseCsvRecords(rawText);
  if (!parsedRecords.ok) {
    return makeHeaderError('MALFORMED_CSV');
  }
  if (parsedRecords.records.length === 0) {
    return makeHeaderError('EMPTY_CSV');
  }

  const [headerRecord, ...dataRecords] = parsedRecords.records;
  const columnIndexByName = new Map<RosterColumn, number>();

  for (let idx = 0; idx < headerRecord.fields.length; idx += 1) {
    const token = normalizeHeaderToken(headerRecord.fields[idx]);
    const mapped = Object.hasOwn(HEADER_ALIASES, token)
      ? HEADER_ALIASES[token]
      : undefined;
    if (!mapped) {
      continue;
    }
    if (columnIndexByName.has(mapped)) {
      return makeHeaderError('DUPLICATE_HEADER');
    }
    columnIndexByName.set(mapped, idx);
  }

  const missingColumns = REQUIRED_COLUMNS.filter(
    (column) => !columnIndexByName.has(column),
  );
  if (missingColumns.length > 0) {
    return makeHeaderError('MISSING_COLUMNS', missingColumns);
  }

  if (dataRecords.length === 0) {
    return makeHeaderError('NO_DATA_ROWS');
  }

  if (dataRecords.length > MAX_ROSTER_IMPORT_ROWS) {
    return makeHeaderError('TOO_MANY_ROWS');
  }

  const fullNameIdx = columnIndexByName.get('full_name')!;
  const studentCodeIdx = columnIndexByName.get('student_code')!;
  const usernameIdx = columnIndexByName.get('username')!;
  const emailIdx = columnIndexByName.get('email');

  const seenStudentCodes = new Set<string>();
  const seenUsernames = new Set<string>();
  const seenEmails = new Set<string>();
  const rows: ParsedRosterRow[] = [];
  const validRows: ValidRosterRow[] = [];

  for (const record of dataRecords) {
    const errors: RosterRowErrorCode[] = [];

    if (record.fields.length > headerRecord.fields.length) {
      errors.push('COLUMN_COUNT_MISMATCH');
    }

    const fullName = (record.fields[fullNameIdx] ?? '').trim();
    const rawStudentCode = (record.fields[studentCodeIdx] ?? '').trim();
    const studentCode = rawStudentCode
      ? normalizeStudentCodeInClass(rawStudentCode)
      : '';
    const displayUsername = (record.fields[usernameIdx] ?? '').trim();
    const username = displayUsername.toLowerCase();
    const rawEmail =
      emailIdx !== undefined ? (record.fields[emailIdx] ?? '').trim() : '';
    const email = rawEmail ? rawEmail.toLowerCase() : null;

    if (!fullName) {
      errors.push('MISSING_FULL_NAME');
    } else if (
      fullName.length < 2 ||
      fullName.length > 100 ||
      /[\x00-\x1f\x7f]/.test(fullName)
    ) {
      errors.push('INVALID_FULL_NAME');
    }

    if (!studentCode) {
      errors.push('MISSING_STUDENT_CODE');
    } else if (!STUDENT_CODE_IN_CLASS_REGEX.test(studentCode)) {
      errors.push('INVALID_STUDENT_CODE');
    } else if (seenStudentCodes.has(studentCode)) {
      errors.push('DUPLICATE_STUDENT_CODE');
    } else {
      seenStudentCodes.add(studentCode);
    }

    if (!displayUsername) {
      errors.push('MISSING_USERNAME');
    } else if (!USERNAME_REGEX.test(displayUsername)) {
      errors.push('INVALID_USERNAME');
    } else if (seenUsernames.has(username)) {
      errors.push('DUPLICATE_USERNAME');
    } else {
      seenUsernames.add(username);
    }

    if (email !== null) {
      if (
        !emailSchema.safeParse(email).success ||
        email.endsWith(`@${ROSTER_EMAIL_DOMAIN}`)
      ) {
        errors.push('INVALID_EMAIL');
      } else if (seenEmails.has(email)) {
        errors.push('DUPLICATE_EMAIL');
      } else {
        seenEmails.add(email);
      }
    }

    const valid = errors.length === 0;
    rows.push({
      rowNumber: record.rowNumber,
      fullName,
      studentCode,
      username,
      displayUsername,
      email,
      valid,
      errors,
    });

    if (valid) {
      validRows.push({
        rowNumber: record.rowNumber,
        fullName,
        studentCode,
        username,
        displayUsername,
        email,
      });
    }
  }

  const validCount = validRows.length;
  const invalidCount = rows.length - validCount;

  return {
    ok: invalidCount === 0 && validCount > 0,
    headerError: null,
    missingColumns: [],
    rows,
    validRows,
    validCount,
    invalidCount,
  };
}

export function deriveRosterPlaceholderEmail(username: string): string {
  return `${username.trim().toLowerCase()}@${ROSTER_EMAIL_DOMAIN}`;
}

/**
 * Escapes a single CSV cell per RFC 4180 while neutralizing spreadsheet formula prefixes by default.
 */
export function escapeRosterCsvCell(
  value: string | null | undefined,
  options: { neutralizeFormula?: boolean } = {},
): string {
  if (value === null || value === undefined) {
    return '';
  }

  const raw = String(value);
  const neutralizeFormula = options.neutralizeFormula ?? true;
  const safeValue =
    neutralizeFormula && /^(?:[=+\-@\t\r\n]|\s+[=+\-@])/.test(raw)
      ? `'${raw}`
      : raw;

  if (/[",\n\r]/.test(safeValue)) {
    return `"${safeValue.replace(/"/g, '""')}"`;
  }

  return safeValue;
}

/**
 * Generates a UTF-8 BOM CSV credential sheet (`full_name,student_code,username,temp_password`).
 */
export function generateCredentialsCsv(
  rows: readonly RosterCredentialRow[],
): string {
  const header = ['full_name', 'student_code', 'username', 'temp_password'].join(
    ',',
  );
  const lines = [header];

  for (const row of rows) {
    const cells = [
      escapeRosterCsvCell(row.fullName),
      escapeRosterCsvCell(row.studentCode),
      escapeRosterCsvCell(row.username),
      escapeRosterCsvCell(row.tempPassword ?? '', { neutralizeFormula: false }),
    ];
    lines.push(cells.join(','));
  }

  return `\uFEFF${lines.join('\r\n')}`;
}

function slugifyAsciiFilenamePart(value: string, fallback: string): string {
  const normalized = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return normalized.slice(0, 48) || fallback;
}

export function buildCredentialsCsvFilename(
  classCode: string,
  now: Date = new Date(),
): string {
  const classSlug = slugifyAsciiFilenamePart(classCode, 'class');
  const safeNow = Number.isNaN(now.getTime()) ? new Date() : now;
  const datePart = safeNow.toISOString().slice(0, 10);
  return `tai-khoan-${classSlug}-${datePart}.csv`;
}

export function buildRosterTemplateCsv(): string {
  const lines = [
    'full_name,student_code,username,email',
    'Nguyễn Văn An,HV01,ck1_51_hv01,an.nguyen@example.com',
    'Trần Thị Bình,HV02,ck1_51_hv02,',
  ];
  return `\uFEFF${lines.join('\r\n')}`;
}
