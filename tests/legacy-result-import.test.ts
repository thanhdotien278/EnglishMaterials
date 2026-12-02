// @vitest-environment node
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  assignments,
  classes,
  classEnrollments,
  courses,
  grades,
  rubrics,
  submissions,
  user,
} from '@/db/schema';
import { CANONICAL_COURSES } from '@/lib/courses/catalog';
import {
  validateCriteriaScores,
  validateInlineAnnotations,
} from '@/lib/grading/rubric';
import {
  CANONICAL_RUBRICS,
  getCanonicalRubricByCode,
} from '@/lib/grading/rubrics-catalog';
import {
  collectLegacyInputSpecs,
  importLegacyBatches,
  importLegacyFiles,
  LegacyImportError,
  resolveSafeLocalPath,
  type LegacyImporterDb,
} from '@/lib/legacy/importer';
import {
  countWords,
  decodeHtmlEntities,
  deriveLegacyEmail,
  deriveLegacyUsername,
  MAX_LEGACY_HTML_BYTES,
  normalizeLegacyClassCode,
  parseLegacyResultHtml,
  parseOptionalIsoDate,
  stripHtmlToPlainText,
} from '@/lib/legacy/result-parser';
import {
  parseLegacyImportCliArgs,
  runLegacyImportCli,
} from '../scripts/import-legacy-results';

// ---------------------------------------------------------------------------
// Anonymized representative legacy HTML fixtures for CK1-51, CH35, and DH58A
// ---------------------------------------------------------------------------

const CK1_51_PARAGRAPH_HTML = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="legacy-ref" content="ck1-51-paragraph-result-batch-1" />
  <meta name="class-code" content="CK1-51" />
  <meta name="rubric-code" content="paragraph" />
  <meta name="term" content="2025-2026" />
  <meta name="batch-date" content="2025-10-28T08:00:00Z" />
  <title>CK1-51 Paragraph Marking Result · Batch 1</title>
</head>
<body>
  <main>
    <h1>CK1-51 · Academic Paragraph Result (Unit 1)</h1>
    <p class="prompt-text">Write a paragraph about the benefits of regular physical exercise for university students.</p>

    <article class="student-result" data-student-code="HV07" data-student-name="Nguyễn Minh Anh">
      <div class="essay-content">
        Regular exercise <mark data-annotation-id="ann-1" data-error-code="GR" data-comment="Chủ ngữ số ít cần động từ chia số ít" data-suggestion="brings">bring</mark> many health benefits to students. Moreover, it helps learners manage stress effectively and stay focused during <mark data-error-code="VOC" data-comment="Collocation học thuật tự nhiên hơn" data-suggestion="intensive examination periods">hard test times</mark>.
      </div>
      <table class="criteria-table">
        <tr data-criterion="task_response" data-score="2.0" data-max="2.5" data-comment="Clear supporting points"></tr>
        <tr data-criterion="coherence_cohesion" data-score="2.25" data-max="2.5" data-comment="Good linking with Moreover"></tr>
        <tr data-criterion="lexical_resource" data-score="1.75" data-max="2.5" data-comment="Improve academic collocations"></tr>
        <tr data-criterion="grammar_accuracy" data-score="2.0" data-max="2.5" data-comment="Minor S-V agreement error"></tr>
      </table>
      <div class="model-rewrite">
        Regular physical exercise brings substantial health benefits to university students. Moreover, it helps learners manage stress effectively and stay focused during intensive examination periods.
      </div>
      <div class="overall-feedback">
        Bài viết có bố cục đoạn rõ ràng, chú ý chia động từ ở ngôi thứ ba số ít và dùng collocation học thuật.
      </div>
    </article>

    <article class="student-result" data-student-code="HV12" data-student-name="Trần Quốc Bảo">
      <div class="essay-content">
        Doing sports every morning keeps our body strong and <span class="err" data-code="SP" data-comment="Lỗi chính tả" data-suggestion="energetic">enegertic</span> throughout the day.
      </div>
      <ul>
        <li data-criterion="Task Response" data-score="2.25" data-max="2.5"></li>
        <li data-criterion="Coherence" data-score="2.0" data-max="2.5"></li>
        <li data-criterion="Vocabulary" data-score="2.0" data-max="2.5"></li>
        <li data-criterion="Grammar" data-score="2.25" data-max="2.5"></li>
      </ul>
      <div class="model-rewrite">Doing sports every morning keeps our body strong and energetic throughout the day.</div>
      <div class="overall-feedback">Ý mạch lạc, cần kiểm tra lại chính tả trước khi nộp.</div>
    </article>
  </main>
</body>
</html>`;

const CH35_SENTENCE_UPGRADE_HTML = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="legacy-ref" content="ch35-sentence-upgrade-result-batch-1" />
  <meta name="class-code" content="CH35" />
  <meta name="rubric-code" content="sentence" />
  <meta name="batch-date" content="2025-10-22T09:30:00Z" />
  <title>CH35 · Sentence Upgrade Marking Results</title>
</head>
<body>
  <main>
    <h1>CH35 · Sentence Upgrade 4 Stages</h1>
    <section class="student-card" data-student-code="HV03" data-student-name="Lê Thị Hồng Nhung">
      <div class="sentence-stage" data-stage="base">Technology changes education.</div>
      <div class="sentence-stage" data-stage="final">
        Modern digital technology, <span class="annotation" data-error-code="GR" data-comment="Mệnh đề quan hệ không xác định dùng which" data-suggestion="which rapidly transforms">that rapidly transforms</span> higher education, enables flexible learning across remote regions.
      </div>
      <div class="essay-content">
        Modern digital technology, <span class="annotation" data-error-code="GR" data-comment="Mệnh đề quan hệ không xác định dùng which" data-suggestion="which rapidly transforms">that rapidly transforms</span> higher education, enables flexible learning across remote regions.
      </div>
      <div class="criteria">
        <div data-criterion="task_accuracy" data-score="2.25" data-max="2.5"></div>
        <div data-criterion="sentence_structure" data-score="2.0" data-max="2.5"></div>
        <div data-criterion="lexical_precision" data-score="2.25" data-max="2.5"></div>
        <div data-criterion="grammar_mechanics" data-score="2.0" data-max="2.5"></div>
      </div>
      <div class="model-rewrite">
        Modern digital technology, which rapidly transforms higher education, enables flexible learning across remote regions.
      </div>
      <div class="overall-feedback">Nâng cấp câu tốt với mệnh đề quan hệ, lưu ý không dùng "that" sau dấu phẩy.</div>
    </section>
  </main>
</body>
</html>`;

const DH58A_VSTEP_TASK1_HTML = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="legacy-ref" content="dh58a-vstep-task1-result-batch-1" />
  <meta name="class-code" content="DH58A" />
  <meta name="rubric-code" content="vstep_task1" />
  <meta name="batch-date" content="2025-11-05T14:00:00Z" />
  <title>DH58A · VSTEP Task 1 Letter Result</title>
</head>
<body>
  <main>
    <h1>DH58A · VSTEP Writing Task 1 (Formal Email)</h1>
    <article class="result-card" data-student-code="HV05" data-student-name="Phạm Đức Thắng">
      <div class="letter-content">
        <p>Dear Sir or Madam,</p>
        <p>I am writing to inquire about the English course schedule. <mark data-error-code="REG" data-comment="Tránh khẩu ngữ trong thư trang trọng" data-suggestion="Could you please provide">Wanna give me</mark> more details about tuition fees?</p>
        <p>Yours faithfully,<br/>Student HV05</p>
      </div>
      <table>
        <tr class="criterion-row" data-criterion="task_fulfillment"><td class="criterion-score">2,25 / 2,5</td></tr>
        <tr class="criterion-row" data-criterion="organization"><td class="criterion-score">2,0 / 2,5</td></tr>
        <tr class="criterion-row" data-criterion="vocabulary"><td class="criterion-score">1,75 / 2,5</td></tr>
        <tr class="criterion-row" data-criterion="grammar"><td class="criterion-score">2,25 / 2,5</td></tr>
      </table>
      <div class="model-rewrite">Dear Sir or Madam, I am writing to inquire about the English course schedule. Could you please provide more details about tuition fees? Yours faithfully, Student HV05</div>
      <div class="overall-feedback">Đủ bố cục thư trang trọng, cần giữ văn phong formal nhất quán.</div>
    </article>
  </main>
</body>
</html>`;

// ---------------------------------------------------------------------------
// PostgreSQL-faithful in-memory Drizzle transaction mock enforcing Story 3.1 constraints
// ---------------------------------------------------------------------------

type TableRow = Record<string, unknown>;

interface InMemoryStore {
  courses: TableRow[];
  rubrics: TableRow[];
  classes: TableRow[];
  assignments: TableRow[];
  user: TableRow[];
  class_enrollments: TableRow[];
  submissions: TableRow[];
  grades: TableRow[];
}

type TableName = keyof InMemoryStore;

const TABLE_MAP = new Map<unknown, TableName>([
  [courses, 'courses'],
  [rubrics, 'rubrics'],
  [classes, 'classes'],
  [assignments, 'assignments'],
  [user, 'user'],
  [classEnrollments, 'class_enrollments'],
  [submissions, 'submissions'],
  [grades, 'grades'],
]);

const COLUMN_TO_JS_KEY: Record<string, string> = {
  id: 'id',
  slug: 'slug',
  code: 'code',
  course_id: 'courseId',
  class_id: 'classId',
  rubric_id: 'rubricId',
  legacy_ref: 'legacyRef',
  username: 'username',
  email: 'email',
  user_id: 'userId',
  assignment_id: 'assignmentId',
  student_id: 'studentId',
  attempt_no: 'attemptNo',
  submission_id: 'submissionId',
  grader_type: 'graderType',
  is_released: 'isReleased',
};

function extractEqFilters(expr: unknown): Record<string, unknown> {
  const filters: Record<string, unknown> = {};
  if (!expr || typeof expr !== 'object') {
    return filters;
  }
  const chunks = (expr as { queryChunks?: unknown[] }).queryChunks;
  if (!Array.isArray(chunks)) {
    return filters;
  }

  // Detect simple eq(col, param) pattern inside chunks
  let pendingCol: string | null = null;
  for (const chunk of chunks) {
    if (!chunk || typeof chunk !== 'object') continue;
    const obj = chunk as Record<string, unknown>;
    if (Array.isArray(obj.queryChunks)) {
      Object.assign(filters, extractEqFilters(obj));
    } else if (typeof obj.name === 'string' && 'table' in obj) {
      pendingCol = COLUMN_TO_JS_KEY[obj.name] ?? obj.name;
    } else if (pendingCol && 'encoder' in obj && 'value' in obj) {
      filters[pendingCol] = obj.value;
      pendingCol = null;
    }
  }
  return filters;
}

function reorderPgJsonb(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(reorderPgJsonb);
  }
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    // PostgreSQL jsonb orders keys by byte length ascending, then lexicographically
    const keys = Object.keys(value as Record<string, unknown>).sort((a, b) =>
      a.length !== b.length ? a.length - b.length : a < b ? -1 : a > b ? 1 : 0,
    );
    for (const k of keys) {
      out[k] = reorderPgJsonb((value as Record<string, unknown>)[k]);
    }
    return out;
  }
  return value;
}

function normalizeRowForPgJsonb(tableName: TableName, row: TableRow): TableRow {
  const copy = { ...row };
  if (tableName === 'assignments' && 'promptConfig' in copy) {
    copy.promptConfig = reorderPgJsonb(copy.promptConfig);
  }
  if (tableName === 'submissions' && 'content' in copy) {
    copy.content = reorderPgJsonb(copy.content);
  }
  if (tableName === 'grades') {
    if ('criteriaScores' in copy) {
      copy.criteriaScores = reorderPgJsonb(copy.criteriaScores);
    }
    if ('inlineAnnotations' in copy) {
      copy.inlineAnnotations = reorderPgJsonb(copy.inlineAnnotations);
    }
  }
  return copy;
}

function createPgMockDb(options?: {
  injectJoinCodeCollisions?: number;
  failOnSubmissionInsertNumber?: number;
}): { db: LegacyImporterDb; store: InMemoryStore } {
  const store: InMemoryStore = {
    courses: CANONICAL_COURSES.map((c) => ({ ...c })),
    rubrics: CANONICAL_RUBRICS.map((r) => ({
      ...r,
      criteria: r.criteria.map((c) => ({ ...c })),
      errorCodes: r.errorCodes.map((e) => ({ ...e })),
    })),
    classes: [],
    assignments: [],
    user: [],
    class_enrollments: [],
    submissions: [],
    grades: [],
  };
  let remainingJoinCodeCollisions = options?.injectJoinCodeCollisions ?? 0;
  let submissionInserts = 0;

  const makePgUniqueError = (constraint: string) => {
    const err = new Error(`duplicate key value violates unique constraint "${constraint}"`) as Error & {
      code: string;
      constraint: string;
    };
    err.code = '23505';
    err.constraint = constraint;
    return err;
  };

  const enforceTableConstraints = (tableName: TableName, draftStore: InMemoryStore, row: TableRow, excludeId?: string) => {
    const rows = draftStore[tableName].filter((r) => r.id !== excludeId);

    if (tableName === 'classes') {
      if (!draftStore.courses.some((c) => c.id === row.courseId)) {
        throw new Error('FK violation: classes.course_id');
      }
      if (rows.some((r) => r.code === row.code)) {
        throw makePgUniqueError('classes_code_unique');
      }
      if (rows.some((r) => r.joinCode === row.joinCode)) {
        throw makePgUniqueError('classes_join_code_unique');
      }
      if (typeof row.aiDailyQuota !== 'number' || row.aiDailyQuota < 0) {
        throw new Error('CHECK violation: classes_ai_daily_quota_check');
      }
    }

    if (tableName === 'assignments') {
      if (!draftStore.courses.some((c) => c.id === row.courseId)) {
        throw new Error('FK violation: assignments.course_id');
      }
      if (row.classId && !draftStore.classes.some((c) => c.id === row.classId)) {
        throw new Error('FK violation: assignments.class_id');
      }
      if (!draftStore.rubrics.some((r) => r.id === row.rubricId)) {
        throw new Error('FK violation: assignments.rubric_id');
      }
      if (row.legacyRef && rows.some((r) => r.legacyRef === row.legacyRef)) {
        throw makePgUniqueError('assignments_legacy_ref_unique');
      }
      if (typeof row.moduleType !== 'string' || row.moduleType.trim() === '') {
        throw new Error('CHECK violation: assignments_module_type_check');
      }
      if (!['draft', 'open', 'closed'].includes(String(row.status))) {
        throw new Error('CHECK violation: assignments_status_check');
      }
      if (typeof row.maxAttempts !== 'number' || row.maxAttempts < 1) {
        throw new Error('CHECK violation: assignments_max_attempts_check');
      }
      if (row.timeLimitSec !== null && row.timeLimitSec !== undefined && Number(row.timeLimitSec) <= 0) {
        throw new Error('CHECK violation: assignments_time_limit_sec_check');
      }
    }

    if (tableName === 'user') {
      if (rows.some((r) => r.email === row.email)) {
        throw makePgUniqueError('user_email_unique');
      }
      if (row.username && rows.some((r) => r.username === row.username)) {
        throw makePgUniqueError('user_username_unique');
      }
      if (!['student', 'teacher', 'admin'].includes(String(row.role))) {
        throw new Error('CHECK violation: user_role_check');
      }
      if (!['vi', 'en'].includes(String(row.preferredLang))) {
        throw new Error('CHECK violation: user_preferred_lang_check');
      }
    }

    if (tableName === 'class_enrollments') {
      if (!draftStore.classes.some((c) => c.id === row.classId)) {
        throw new Error('FK violation: class_enrollments.class_id');
      }
      if (!draftStore.user.some((u) => u.id === row.userId)) {
        throw new Error('FK violation: class_enrollments.user_id');
      }
      if (rows.some((r) => r.classId === row.classId && r.userId === row.userId)) {
        throw makePgUniqueError('class_enrollments_class_user_uidx');
      }
      if (!['active', 'dropped'].includes(String(row.status))) {
        throw new Error('CHECK violation: class_enrollments_status_check');
      }
    }

    if (tableName === 'submissions') {
      if (!draftStore.assignments.some((a) => a.id === row.assignmentId)) {
        throw new Error('FK violation: submissions.assignment_id');
      }
      if (!draftStore.user.some((u) => u.id === row.studentId)) {
        throw new Error('FK violation: submissions.student_id');
      }
      if (
        rows.some(
          (r) =>
            r.assignmentId === row.assignmentId &&
            r.studentId === row.studentId &&
            r.attemptNo === row.attemptNo,
        )
      ) {
        throw makePgUniqueError('submissions_assignment_student_attempt_uidx');
      }
      if (typeof row.attemptNo !== 'number' || row.attemptNo < 1) {
        throw new Error('CHECK violation: submissions_attempt_no_check');
      }
      if (typeof row.wordCount !== 'number' || row.wordCount < 0) {
        throw new Error('CHECK violation: submissions_word_count_check');
      }
      if (typeof row.durationSec !== 'number' || row.durationSec < 0) {
        throw new Error('CHECK violation: submissions_duration_sec_check');
      }
      if (
        !['draft', 'submitted', 'ai_graded', 'teacher_reviewed', 'released'].includes(
          String(row.status),
        )
      ) {
        throw new Error('CHECK violation: submissions_status_check');
      }
      const isDraft = row.status === 'draft';
      const hasSubmittedAt = row.submittedAt instanceof Date;
      if ((isDraft && hasSubmittedAt) || (!isDraft && !hasSubmittedAt)) {
        throw new Error('CHECK violation: submissions_submitted_at_check');
      }
    }

    if (tableName === 'grades') {
      if (!draftStore.submissions.some((s) => s.id === row.submissionId)) {
        throw new Error('FK violation: grades.submission_id');
      }
      if (
        rows.some(
          (r) =>
            r.submissionId === row.submissionId && r.graderType === row.graderType,
        )
      ) {
        throw makePgUniqueError('grades_submission_grader_type_uidx');
      }
      if (
        row.isReleased === true &&
        rows.some((r) => r.submissionId === row.submissionId && r.isReleased === true)
      ) {
        throw makePgUniqueError('grades_submission_released_uidx');
      }
      if (!['ai', 'teacher'].includes(String(row.graderType))) {
        throw new Error('CHECK violation: grades_grader_type_check');
      }
      if (row.graderType === 'ai' && row.graderId !== null && row.graderId !== undefined) {
        throw new Error('CHECK violation: grades_ai_grader_id_check');
      }
      if (typeof row.maxScore !== 'number' || row.maxScore <= 0) {
        throw new Error('CHECK violation: grades_max_score_check');
      }
      if (
        typeof row.totalScore !== 'number' ||
        row.totalScore < 0 ||
        row.totalScore > row.maxScore
      ) {
        throw new Error('CHECK violation: grades_total_score_check');
      }
      const hasReleasedAt = row.releasedAt instanceof Date;
      if (
        (row.isReleased === false && hasReleasedAt) ||
        (row.isReleased === true && !hasReleasedAt)
      ) {
        throw new Error('CHECK violation: grades_released_at_check');
      }
    }
  };

  const cloneStore = (src: InMemoryStore): InMemoryStore => ({
    courses: src.courses.map((r) => ({ ...r })),
    rubrics: src.rubrics.map((r) => ({ ...r })),
    classes: src.classes.map((r) => ({ ...r })),
    assignments: src.assignments.map((r) => ({ ...r })),
    user: src.user.map((r) => ({ ...r })),
    class_enrollments: src.class_enrollments.map((r) => ({ ...r })),
    submissions: src.submissions.map((r) => ({ ...r })),
    grades: src.grades.map((r) => ({ ...r })),
  });

  const createTxRunner = (draftRef: { current: InMemoryStore }) => {
    let aborted = false;

    const assertNotAborted = () => {
      if (aborted) {
        const err = new Error(
          'current transaction is aborted, commands ignored until end of transaction block',
        ) as Error & { code: string };
        err.code = '25P02';
        throw err;
      }
    };

    const tx = {
      transaction: async (spCallback: (sp: unknown) => Promise<unknown>) => {
        assertNotAborted();
        const savepointSnapshot = cloneStore(draftRef.current);
        const spRunner = createTxRunner(draftRef);
        try {
          return await spCallback(spRunner);
        } catch (err) {
          // SAVEPOINT rollback restores state without aborting outer transaction
          draftRef.current = savepointSnapshot;
          throw err;
        }
      },
      select: () => ({
        from: (table: unknown) => {
          const tableName = TABLE_MAP.get(table);
          if (!tableName) throw new Error('Unknown table in mock select');
          return {
            where: (expr: unknown) => {
              assertNotAborted();
              const filters = extractEqFilters(expr);
              const matched = draftRef.current[tableName].filter((row) =>
                Object.entries(filters).every(([k, v]) => row[k] === v),
              );
              return {
                limit: async (n: number) => matched.slice(0, n),
              };
            },
          };
        },
      }),
      insert: (table: unknown) => {
        const tableName = TABLE_MAP.get(table);
        if (!tableName) throw new Error('Unknown table in mock insert');
        return {
          values: async (row: TableRow) => {
            assertNotAborted();
            try {
              if (tableName === 'classes' && remainingJoinCodeCollisions > 0) {
                remainingJoinCodeCollisions -= 1;
                throw makePgUniqueError('classes_join_code_unique');
              }
              if (tableName === 'submissions') {
                submissionInserts += 1;
                if (
                  options?.failOnSubmissionInsertNumber !== undefined &&
                  submissionInserts === options.failOnSubmissionInsertNumber
                ) {
                  throw new Error('Injected mid-batch submission write failure');
                }
              }
              enforceTableConstraints(tableName, draftRef.current, row);
              draftRef.current[tableName].push(
                normalizeRowForPgJsonb(tableName, row),
              );
            } catch (err) {
              aborted = true;
              throw err;
            }
          },
        };
      },
      update: (table: unknown) => {
        const tableName = TABLE_MAP.get(table);
        if (!tableName) throw new Error('Unknown table in mock update');
        return {
          set: (patch: TableRow) => ({
            where: async (expr: unknown) => {
              assertNotAborted();
              try {
                const filters = extractEqFilters(expr);
                for (let idx = 0; idx < draftRef.current[tableName].length; idx += 1) {
                  const row = draftRef.current[tableName][idx];
                  const matches = Object.entries(filters).every(
                    ([k, v]) => row[k] === v,
                  );
                  if (matches) {
                    const updated = normalizeRowForPgJsonb(tableName, {
                      ...row,
                      ...patch,
                    });
                    enforceTableConstraints(
                      tableName,
                      draftRef.current,
                      updated,
                      String(row.id),
                    );
                    draftRef.current[tableName][idx] = updated;
                  }
                }
              } catch (err) {
                aborted = true;
                throw err;
              }
            },
          }),
        };
      },
    };

    return tx;
  };

  const db: LegacyImporterDb = {
    transaction: (async (callback: (tx: unknown) => Promise<unknown>) => {
      const draftRef = { current: cloneStore(store) };
      const tx = createTxRunner(draftRef);
      const result = await callback(tx);
      // Commit draft into live store only when callback succeeds
      (Object.keys(store) as TableName[]).forEach((key) => {
        store[key] = draftRef.current[key];
      });
      return result;
    }) as LegacyImporterDb['transaction'],
  };

  return { db, store };
}

const tempDirs: string[] = [];

function createTempWorkspace(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'englishmaterials-legacy-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// 1. Parser Tests (Paragraph, Sentence Upgrade, VSTEP Task 1 + JSON format)
// ---------------------------------------------------------------------------

describe('Legacy result HTML parser — 3 portal types (CK1-51, CH35, DH58A)', () => {
  it('parses CK1-51 Paragraph HTML with exact inline annotation offsets and canonical rubric scores', () => {
    const parsed = parseLegacyResultHtml(CK1_51_PARAGRAPH_HTML);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const { batch } = parsed;
    expect(batch.legacyRef).toBe('ck1-51-paragraph-result-batch-1');
    expect(batch.classCode).toBe('CK1-51');
    expect(batch.courseSlug).toBe('ck1');
    expect(batch.rubricCode).toBe('paragraph');
    expect(batch.moduleType).toBe('paragraph');
    expect(batch.term).toBe('2025-2026');
    expect(batch.status).toBe('closed');
    expect(batch.batchDate).toBe('2025-10-28T08:00:00.000Z');
    expect(batch.students).toHaveLength(2);

    const paragraphRubric = getCanonicalRubricByCode('paragraph')!;
    const hv07 = batch.students[0];
    expect(hv07.studentCode).toBe('HV07');
    expect(hv07.fullName).toBe('Nguyễn Minh Anh');
    expect(hv07.username).toBe('ck1_51_hv07');
    expect(hv07.email).toBe('ck1_51_hv07@legacy.englishmaterials.local');
    expect(hv07.totalScore).toBe(8);
    expect(hv07.maxScore).toBe(10);
    expect(hv07.wordCount).toBe(countWords(hv07.content.text!));
    expect(hv07.inlineAnnotations).toHaveLength(2);
    expect(hv07.inlineAnnotations[0].quote).toBe('bring');
    expect(hv07.inlineAnnotations[1].quote).toBe('hard test times');

    const annCheck = validateInlineAnnotations(hv07.inlineAnnotations, {
      text: hv07.content.text,
      rubric: paragraphRubric,
    });
    expect(annCheck.ok).toBe(true);

    const criteriaCheck = validateCriteriaScores(
      paragraphRubric,
      hv07.criteriaScores,
    );
    expect(criteriaCheck.ok).toBe(true);
  });

  it('parses CH35 Sentence Upgrade HTML, normalizes CH35 -> CH-35, and extracts stages + annotations', () => {
    const parsed = parseLegacyResultHtml(CH35_SENTENCE_UPGRADE_HTML);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const { batch } = parsed;
    expect(batch.classCode).toBe('CH-35');
    expect(batch.courseSlug).toBe('ch');
    expect(batch.rubricCode).toBe('sentence');
    expect(batch.moduleType).toBe('sentence');
    expect(batch.students).toHaveLength(1);

    const hv03 = batch.students[0];
    expect(hv03.username).toBe('ch_35_hv03');
    expect(hv03.email).toBe('ch_35_hv03@legacy.englishmaterials.local');
    expect(hv03.content.sections?.base).toBe('Technology changes education.');
    expect(hv03.totalScore).toBe(8.5);
    expect(hv03.inlineAnnotations).toHaveLength(1);
    expect(hv03.inlineAnnotations[0].quote).toBe('that rapidly transforms');

    const sentenceRubric = getCanonicalRubricByCode('sentence')!;
    expect(
      validateInlineAnnotations(hv03.inlineAnnotations, {
        text: hv03.content.text,
        rubric: sentenceRubric,
      }).ok,
    ).toBe(true);
  });

  it('parses DH58A VSTEP Task 1 HTML with Vietnamese comma decimals and paragraph breaks', () => {
    const parsed = parseLegacyResultHtml(DH58A_VSTEP_TASK1_HTML);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const { batch } = parsed;
    expect(batch.classCode).toBe('DH58A');
    expect(batch.courseSlug).toBe('life-pre');
    expect(batch.rubricCode).toBe('vstep_task1');
    expect(batch.moduleType).toBe('vstep_task1');

    const hv05 = batch.students[0];
    expect(hv05.username).toBe('dh58a_hv05');
    expect(hv05.totalScore).toBe(8.25);
    expect(hv05.content.text).toContain('Dear Sir or Madam,\n\nI am writing');
    expect(hv05.inlineAnnotations[0]).toMatchObject({
      errorCode: 'REG',
      quote: 'Wanna give me',
      suggestion: 'Could you please provide',
    });

    const vstepRubric = getCanonicalRubricByCode('vstep_task1')!;
    expect(
      validateInlineAnnotations(hv05.inlineAnnotations, {
        text: hv05.content.text,
        rubric: vstepRubric,
      }).ok,
    ).toBe(true);
  });

  it('parses embedded <script type="application/json"> legacy payload safely', () => {
    const jsonHtml = `<!DOCTYPE html><html><head><title>CK1-51 JSON Result</title></head><body>
      <script type="application/json" id="results-data">${JSON.stringify({
        legacyRef: 'ck1-51-json-paragraph-02',
        classCode: 'CK1-51',
        rubricCode: 'paragraph',
        title: 'CK1-51 Paragraph Batch 2',
        students: [
          {
            studentCode: 'HV09',
            fullName: 'Đỗ Hoàng <b>Nam</b><script>alert(1)</script>',
            essayHtml:
              'Students <mark data-code="GR" data-comment="Wrong tense" data-suggestion="studied">studyed</mark> hard.<script>evil()</script>',
            criteriaScores: {
              task_response: 2.0,
              coherence_cohesion: 2.0,
              lexical_resource: 2.0,
              grammar_accuracy: 1.5,
            },
            modelRewrite: 'Students studied hard.<img src=x onerror=alert(1)>',
            overallFeedback: 'Good effort!',
          },
        ],
      }).replace(/<\//g, '<\\/')}</script>
    </body></html>`;

    const parsed = parseLegacyResultHtml(jsonHtml);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const student = parsed.batch.students[0];
    expect(student.fullName).toBe('Đỗ Hoàng Nam');
    expect(student.content.text).toBe('Students studyed hard.');
    expect(student.modelRewrite).toBe('Students studied hard.');
    expect(student.totalScore).toBe(7.5);
    expect(student.inlineAnnotations[0].quote).toBe('studyed');
  });
});

// ---------------------------------------------------------------------------
// 2. Security, Unicode, ReDoS, and Edge-Case Parser Tests
// ---------------------------------------------------------------------------

describe('Parser security, Unicode offsets, and edge cases', () => {
  it('strips <script>, <style>, <iframe>, event handlers, and javascript: URLs without breaking annotation offsets', () => {
    const hostileHtml = `<!DOCTYPE html>
    <html>
    <head>
      <meta name="legacy-ref" content="ck1-51-xss-check" />
      <meta name="class-code" content="CK1-51" />
      <meta name="rubric-code" content="paragraph" />
      <title>CK1-51 Paragraph Security Test</title>
      <style>body { color: red; }</style>
      <script>window.__pwned = true; alert("xss");</script>
    </head>
    <body onload="alert(1)">
      <article class="student-result" data-student-code="HV01" data-student-name="Nguyễn <script>alert(1)</script>An">
        <div class="essay-content">
          <iframe src="https://evil.invalid">secret</iframe>
          <a href="javascript:alert(1)" onclick="steal()">Education</a>
          <mark data-code="GR" data-comment="Fix <script>bad()</script>verb" data-suggestion="is <img src=x onerror=alert(1)>vital">are<script>alert(2)</script> important</mark>
          <img src="x" onerror="alert(3)" /> for society.
        </div>
        <div data-criterion="task_response" data-score="2.0" data-max="2.5"></div>
        <div data-criterion="coherence_cohesion" data-score="2.0" data-max="2.5"></div>
        <div data-criterion="lexical_resource" data-score="2.0" data-max="2.5"></div>
        <div data-criterion="grammar_accuracy" data-score="1.5" data-max="2.5"></div>
        <div class="model-rewrite">Education is vital.<script>evil()</script></div>
        <div class="overall-feedback">Tốt <img src=x onerror=evil()> nhé!</div>
      </article>
    </body>
    </html>`;

    const parsed = parseLegacyResultHtml(hostileHtml);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const student = parsed.batch.students[0];
    expect(student.fullName).toBe('Nguyễn An');
    expect(student.content.text).toBe('Education are important for society.');
    expect(student.content.text).not.toContain('alert');
    expect(student.content.text).not.toContain('secret');
    expect(student.modelRewrite).toBe('Education is vital.');
    expect(student.overallFeedback).toBe('Tốt nhé!');
    expect(student.inlineAnnotations[0]).toMatchObject({
      quote: 'are important',
      errorCode: 'GR',
      comment: 'Fix verb',
      suggestion: 'is vital',
    });

    const paragraphRubric = getCanonicalRubricByCode('paragraph')!;
    expect(
      validateInlineAnnotations(student.inlineAnnotations, {
        text: student.content.text,
        rubric: paragraphRubric,
      }).ok,
    ).toBe(true);
  });

  it('computes exact UTF-16 offsets across Vietnamese diacritics, HTML entities, and emoji surrogate pairs', () => {
    const unicodeHtml = `<!DOCTYPE html><html><head>
      <meta name="legacy-ref" content="ck1-51-unicode-offsets" />
      <meta name="class-code" content="CK1-51" />
      <meta name="rubric-code" content="paragraph" />
      <title>CK1-51 Unicode Test</title>
    </head><body>
      <article class="student-result" data-student-code="HV08" data-student-name="Võ Thị Mỹ Duyên">
        <div class="essay-content">
          🎯 Học tập &amp; rèn luyện: <mark data-code="VOC" data-comment="Diễn đạt tiếng Việt &amp; Anh" data-suggestion="dedicated learners">người học chăm chỉ 🚀</mark> luôn tiến bộ.
        </div>
        <div data-criterion="task_response" data-score="2.5" data-max="2.5"></div>
        <div data-criterion="coherence_cohesion" data-score="2.5" data-max="2.5"></div>
        <div data-criterion="lexical_resource" data-score="2.5" data-max="2.5"></div>
        <div data-criterion="grammar_accuracy" data-score="2.5" data-max="2.5"></div>
      </article>
    </body></html>`;

    const parsed = parseLegacyResultHtml(unicodeHtml);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const student = parsed.batch.students[0];
    const ann = student.inlineAnnotations[0];
    expect(student.content.text!.slice(ann.start, ann.end)).toBe(
      'người học chăm chỉ 🚀',
    );
    expect(ann.comment).toBe('Diễn đạt tiếng Việt & Anh');

    const paragraphRubric = getCanonicalRubricByCode('paragraph')!;
    expect(
      validateInlineAnnotations(student.inlineAnnotations, {
        text: student.content.text,
        rubric: paragraphRubric,
      }).ok,
    ).toBe(true);
  });

  it('completes malformed pathological HTML quickly without ReDoS backtracking', () => {
    const pathological = `<div ${'data-x="abc" '.repeat(3000)}>${'<span '.repeat(4000)}unclosed`;
    const start = performance.now();
    const stripped = stripHtmlToPlainText(pathological);
    const elapsedMs = performance.now() - start;

    expect(typeof stripped).toBe('string');
    expect(elapsedMs).toBeLessThan(500);
  });

  it('rejects duplicate student codes, missing criteria, invalid error codes, empty HTML, and oversized HTML', () => {
    expect(parseLegacyResultHtml('   ').ok).toBe(false);

    const oversized = 'a'.repeat(MAX_LEGACY_HTML_BYTES + 1);
    const oversizedRes = parseLegacyResultHtml(oversized);
    expect(oversizedRes.ok).toBe(false);
    if (!oversizedRes.ok) {
      expect(oversizedRes.errors[0].code).toBe('HTML_TOO_LARGE');
    }

    const dupHtml = CK1_51_PARAGRAPH_HTML.replace(
      'data-student-code="HV12"',
      'data-student-code="HV07"',
    );
    const dupRes = parseLegacyResultHtml(dupHtml);
    expect(dupRes.ok).toBe(false);
    if (!dupRes.ok) {
      expect(dupRes.errors.some((e) => e.code === 'DUPLICATE_STUDENT_CODE')).toBe(
        true,
      );
    }

    const badErrorCodeHtml = CK1_51_PARAGRAPH_HTML.replace(
      'data-error-code="GR"',
      'data-error-code="UNKNOWN_CODE"',
    );
    const badCodeRes = parseLegacyResultHtml(badErrorCodeHtml);
    expect(badCodeRes.ok).toBe(false);
    if (!badCodeRes.ok) {
      expect(badCodeRes.errors.some((e) => e.code === 'INVALID_ERROR_CODE')).toBe(
        true,
      );
    }

    const missingCriteriaHtml = `<!DOCTYPE html><html><head>
      <meta name="legacy-ref" content="ck1-51-broken" />
      <meta name="class-code" content="CK1-51" />
      <meta name="rubric-code" content="paragraph" />
      <title>Broken Batch</title>
    </head><body>
      <article class="student-result" data-student-code="HV01" data-student-name="Student One">
        <div class="essay-content">Some text here.</div>
      </article>
    </body></html>`;
    const missingRes = parseLegacyResultHtml(missingCriteriaHtml);
    expect(missingRes.ok).toBe(false);
    if (!missingRes.ok) {
      expect(missingRes.errors.some((e) => e.code === 'MISSING_CRITERION')).toBe(
        true,
      );
    }
  });

  it('normalizes class codes, usernames (including >30 chars), emails, and HTML entities deterministically', () => {
    expect(normalizeLegacyClassCode('ch35')).toBe('CH-35');
    expect(normalizeLegacyClassCode('CH-35')).toBe('CH-35');
    expect(normalizeLegacyClassCode('ck1_51')).toBe('CK1-51');
    expect(normalizeLegacyClassCode('DH-58A')).toBe('DH58A');

    expect(deriveLegacyUsername('CK1-51', 'HV07')).toBe('ck1_51_hv07');
    expect(deriveLegacyUsername('CH35', 'HV03')).toBe('ch_35_hv03');
    expect(deriveLegacyUsername('CH-35', 'HV03')).toBe('ch_35_hv03');
    expect(deriveLegacyUsername('DH58A', 'HV12')).toBe('dh58a_hv12');

    const longUsername = deriveLegacyUsername(
      'VERY_LONG_LEGACY_CLASS_CODE_2026',
      'STUDENT_CODE_99999',
    );
    expect(longUsername.length).toBeLessThanOrEqual(30);
    expect(deriveLegacyEmail('CK1_51_HV07')).toBe(
      'ck1_51_hv07@legacy.englishmaterials.local',
    );

    // Rejects unpaired surrogate & null numeric entities cleanly
    expect(decodeHtmlEntities('A&#0;B&#xD800;C&amp;D')).toBe('ABC&D');
  });
});

// ---------------------------------------------------------------------------
// 3. Path Security Tests (Path Traversal, Symlinks, Extensions, Remote URLs)
// ---------------------------------------------------------------------------

describe('CLI / Importer path traversal and input boundary checks', () => {
  it('blocks ../ path traversal, symlink escapes, control chars, URLs, and non-HTML files with exact error codes, while permitting valid ..filename.html', () => {
    const baseDir = createTempWorkspace();
    const outsideDir = createTempWorkspace();
    const outsideFile = path.join(outsideDir, 'secret.html');
    writeFileSync(outsideFile, CK1_51_PARAGRAPH_HTML, 'utf8');

    const escapeLink = path.join(baseDir, 'escape-link.html');
    symlinkSync(outsideFile, escapeLink);

    const txtFile = path.join(baseDir, 'notes.txt');
    writeFileSync(txtFile, 'not html', 'utf8');

    // Valid filename starting with ".." inside baseDir must NOT be falsely rejected
    const doubleDotFile = path.join(baseDir, '..batch.html');
    writeFileSync(doubleDotFile, CK1_51_PARAGRAPH_HTML, 'utf8');
    expect(resolveSafeLocalPath('..batch.html', baseDir)).toContain(
      '..batch.html',
    );

    // Symlinked directory ending in .html inside a clean input dir is skipped cleanly
    const cleanDir = createTempWorkspace();
    writeFileSync(
      path.join(cleanDir, '..batch.html'),
      CK1_51_PARAGRAPH_HTML,
      'utf8',
    );
    const subDir = path.join(cleanDir, 'subdir');
    mkdirSync(subDir);
    symlinkSync(subDir, path.join(cleanDir, 'dir-link.html'));
    const collected = collectLegacyInputSpecs({
      inputs: ['.'],
      allowedBaseDir: cleanDir,
    });
    expect(collected).toHaveLength(1);

    const expectImportCode = (fn: () => unknown, expectedCode: string) => {
      try {
        fn();
        expect.unreachable(`Expected LegacyImportError(${expectedCode})`);
      } catch (err) {
        expect(err).toBeInstanceOf(LegacyImportError);
        expect((err as LegacyImportError).code).toBe(expectedCode);
      }
    };

    const relativeEscape = path.relative(baseDir, outsideFile);
    expectImportCode(
      () => resolveSafeLocalPath(relativeEscape, baseDir),
      'PATH_TRAVERSAL',
    );
    expectImportCode(
      () => resolveSafeLocalPath('escape-link.html', baseDir),
      'PATH_TRAVERSAL',
    );
    expectImportCode(
      () => resolveSafeLocalPath('file\0.html', baseDir),
      'INVALID_PATH',
    );
    expectImportCode(
      () => resolveSafeLocalPath('file\nname.html', baseDir),
      'INVALID_PATH',
    );
    expectImportCode(
      () => resolveSafeLocalPath('https://example.com/result.html', baseDir),
      'REMOTE_PATH_FORBIDDEN',
    );
    expectImportCode(
      () =>
        collectLegacyInputSpecs({
          inputs: ['notes.txt'],
          allowedBaseDir: baseDir,
        }),
      'INVALID_FILE_TYPE',
    );
  });

  it('handles parser edge cases: <main data-*>, <h2> before .student-name, self-closing unquoted attr, MIME params, BOM, SVG, lone surrogates, multi-stage fallback, Grammar Accuracy, and strict ISO dates', () => {
    // 1. Multi-stage Sentence Upgrade WITHOUT .essay-content wrapper + nested stage + <main data-*> + <h2> before .student-name + <div data-x=1/> + <svg> + Grammar Accuracy
    const multiStageHtml = `<!DOCTYPE html>
    <html>
    <head><title>Ignored Title</title></head>
    <body>
      <svg><title>Icon Title</title><text>SVG Noise</text></svg>
      <main data-legacy-ref="ch35-multi-stage-fallback" data-class-code="CH35" data-rubric-code="sentence">
        <h1>CH35 Multi-Stage Sentence Upgrade</h1>
        <article class="student-result" data-student-code="HV14">
          <div data-x=1/>
          <h2>Kết quả chấm bài</h2>
          <span class="student-name">Hoàng Minh Khôi</span>
          <div class="sentence-stage" data-stage="stage_1">
            Students <mark data-code="GR" data-comment="S-V" data-suggestion="study">studies</mark> English.
            <span data-stage="nested_ignored"></span>
          </div>
          <div class="sentence-stage" data-stage="stage_2">
            University students actively <mark data-code="VOC" data-comment="Word choice" data-suggestion="enhance">upgrade</mark> academic English.
          </div>
          <div class="criterion-row" data-criterion="Task Accuracy">Task Accuracy 2.25 / 2.5</div>
          <div class="criterion-row" data-criterion="Sentence Structure">Sentence Structure 2.0 / 2.5</div>
          <div class="criterion-row" data-criterion="Lexical Precision">Lexical Precision 2.25 / 2.5</div>
          <div class="criterion-row" data-criterion="Grammar Accuracy">Grammar Accuracy 2.0 / 2.5</div>
        </article>
      </main>
    </body>
    </html>`;

    const multi = parseLegacyResultHtml(multiStageHtml);
    expect(multi.ok).toBe(true);
    if (multi.ok) {
      expect(multi.batch.legacyRef).toBe('ch35-multi-stage-fallback');
      expect(multi.batch.classCode).toBe('CH-35');
      expect(multi.batch.rubricCode).toBe('sentence');
      const s = multi.batch.students[0];
      expect(s.fullName).toBe('Hoàng Minh Khôi');
      expect(s.content.text).toBe(
        'Students studies English.\nUniversity students actively upgrade academic English.',
      );
      expect(s.inlineAnnotations).toHaveLength(2);
      expect(s.content.text!.slice(s.inlineAnnotations[0].start, s.inlineAnnotations[0].end)).toBe('studies');
      expect(s.content.text!.slice(s.inlineAnnotations[1].start, s.inlineAnnotations[1].end)).toBe('upgrade');
      expect(
        validateInlineAnnotations(s.inlineAnnotations, {
          text: s.content.text,
          rubric: getCanonicalRubricByCode('sentence')!,
        }).ok,
      ).toBe(true);
    }

    // 2. JSON script with charset MIME param, UTF-8 BOM, non-array inlineAnnotations + array inline_annotations, lone surrogates, and prototype keys
    const loneHigh = String.fromCharCode(0xd800);
    const jsonMimeHtml = `<html><body>
      <script type="application/json; charset=utf-8">\uFEFF${JSON.stringify({
        legacyRef: 'ck1-51-json-edge',
        classCode: 'CK1-51',
        className: '<script>evil()</script>',
        rubricCode: 'paragraph',
        title: 'CK1-51 JSON Edge',
        students: [
          {
            studentCode: 'HV20',
            fullName: `Trần ${loneHigh}Lan`,
            content: 'Line one.\nLine two has error.',
            sections: { __proto__: 'bad', intro: 'Line one.' },
            inlineAnnotations: { not: 'an array' },
            inline_annotations: [
              {
                id: 'a1',
                start: 10,
                end: 18,
                quote: 'Line two',
                errorCode: 'GR',
                comment: 'Check phrasing',
                suggestion: 'Second line',
              },
            ],
            criteriaScores: {
              task_response: 2.0,
              coherence_cohesion: 2.0,
              lexical_resource: 2.0,
              grammar_accuracy: 2.0,
            },
          },
        ],
      }).replace(/<\//g, '<\\/')}</script>
    </body></html>`;

    const jsonEdge = parseLegacyResultHtml(jsonMimeHtml);
    expect(jsonEdge.ok).toBe(true);
    if (jsonEdge.ok) {
      expect(jsonEdge.batch.className).toBe('CK1-51 · Tiếng Anh B1');
      const s = jsonEdge.batch.students[0];
      expect(s.fullName).toBe('Trần Lan');
      expect(s.content.text).toBe('Line one.\nLine two has error.');
      expect(Object.hasOwn(s.content.sections ?? {}, '__proto__')).toBe(false);
      expect(s.inlineAnnotations).toHaveLength(1);
    }

    // 3. Non-string fullName in JSON must NOT coerce to "[object Object]"
    const objNameHtml = `<html><body><script type="application/json">${JSON.stringify({
      legacyRef: 'ck1-51-bad-name',
      classCode: 'CK1-51',
      rubricCode: 'paragraph',
      title: 'Bad Name',
      students: [
        {
          studentCode: 'HV21',
          fullName: { bad: true },
          content: 'Hello world.',
          criteriaScores: {
            task_response: 2,
            coherence_cohesion: 2,
            lexical_resource: 2,
            grammar_accuracy: 2,
          },
        },
      ],
    })}</script></body></html>`;
    const objNameRes = parseLegacyResultHtml(objNameHtml);
    expect(objNameRes.ok).toBe(false);
    if (!objNameRes.ok) {
      expect(objNameRes.errors.some((e) => e.code === 'MISSING_STUDENT_NAME')).toBe(true);
    }

    // 4. Strict ISO date parsing rejects "Batch 1" and rolled-over "2025-02-31"
    expect(parseOptionalIsoDate('Batch 1')).toBeNull();
    expect(parseOptionalIsoDate('2025-02-31')).toBeNull();
    expect(parseOptionalIsoDate('2025-10-28')).toBe('2025-10-28T00:00:00.000Z');
  });
});

// ---------------------------------------------------------------------------
// 4. Transactional Idempotency & PostgreSQL Constraint Tests
// ---------------------------------------------------------------------------

describe('Idempotent transactional legacy importer (NFR5 + Story 3.1 constraints)', () => {
  it('imports all 3 classes/types and yields 0 duplicates and 0 inserts on second run', async () => {
    const p1 = parseLegacyResultHtml(CK1_51_PARAGRAPH_HTML);
    const p2 = parseLegacyResultHtml(CH35_SENTENCE_UPGRADE_HTML);
    const p3 = parseLegacyResultHtml(DH58A_VSTEP_TASK1_HTML);
    expect(p1.ok && p2.ok && p3.ok).toBe(true);
    if (!p1.ok || !p2.ok || !p3.ok) return;

    const { db, store } = createPgMockDb();
    const fixedNow = new Date('2026-12-02T06:00:00.000Z');

    // Run 1: fresh import
    const first = await importLegacyBatches([p1.batch, p2.batch, p3.batch], {
      db,
      now: fixedNow,
    });

    expect(first.dryRun).toBe(false);
    expect(first.batchesProcessed).toBe(3);
    expect(first.totalStudents).toBe(4);
    expect(first.totals).toEqual({
      classes: { inserted: 3, updated: 0, skipped: 0 },
      assignments: { inserted: 3, updated: 0, skipped: 0 },
      users: { inserted: 4, updated: 0, skipped: 0 },
      enrollments: { inserted: 4, updated: 0, skipped: 0 },
      submissions: { inserted: 4, updated: 0, skipped: 0 },
      grades: { inserted: 4, updated: 0, skipped: 0 },
    });

    expect(store.classes).toHaveLength(3);
    expect(store.assignments).toHaveLength(3);
    expect(store.user).toHaveLength(4);
    expect(store.class_enrollments).toHaveLength(4);
    expect(store.submissions).toHaveLength(4);
    expect(store.grades).toHaveLength(4);

    // Verify PostgreSQL Story 3.1 invariants on stored rows
    for (const u of store.user) {
      expect(u.role).toBe('student');
      expect(u.mustChangePassword).toBe(true);
      expect(String(u.email)).toMatch(/@legacy\.englishmaterials\.local$/);
    }
    for (const sub of store.submissions) {
      expect(sub.attemptNo).toBe(1);
      expect(sub.status).toBe('released');
      expect(sub.submittedAt).toBeInstanceOf(Date);
    }
    for (const g of store.grades) {
      expect(g.graderType).toBe('teacher');
      expect(g.isReleased).toBe(true);
      expect(g.releasedAt).toBeInstanceOf(Date);
    }

    const originalJoinCodes = new Map(
      store.classes.map((c) => [c.code, c.joinCode]),
    );

    // Run 2: exact re-run -> 0 inserted, 0 updated, 0 duplicates
    const second = await importLegacyBatches([p1.batch, p2.batch, p3.batch], {
      db,
      now: new Date('2026-12-02T07:00:00.000Z'),
    });

    expect(second.totals).toEqual({
      classes: { inserted: 0, updated: 0, skipped: 3 },
      assignments: { inserted: 0, updated: 0, skipped: 3 },
      users: { inserted: 0, updated: 0, skipped: 4 },
      enrollments: { inserted: 0, updated: 0, skipped: 4 },
      submissions: { inserted: 0, updated: 0, skipped: 4 },
      grades: { inserted: 0, updated: 0, skipped: 4 },
    });

    expect(store.classes).toHaveLength(3);
    expect(store.assignments).toHaveLength(3);
    expect(store.user).toHaveLength(4);
    expect(store.class_enrollments).toHaveLength(4);
    expect(store.submissions).toHaveLength(4);
    expect(store.grades).toHaveLength(4);

    // Existing class join codes are preserved across re-runs
    for (const c of store.classes) {
      expect(c.joinCode).toBe(originalJoinCodes.get(c.code));
    }
  });

  it('un-releases existing AI grades on both initial insert and update, and preserves live LMS teacher grades (graderId !== null)', async () => {
    const parsed = parseLegacyResultHtml(CK1_51_PARAGRAPH_HTML);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const { db, store } = createPgMockDb();
    await importLegacyBatches([parsed.batch], { db });

    // Seed a released AI grade on HV07 submission while removing HV07's teacher grade to exercise the INSERT path
    const hv07User = store.user.find((u) => u.username === 'ck1_51_hv07')!;
    const hv07Sub = store.submissions.find((s) => s.studentId === hv07User.id)!;
    const hv12User = store.user.find((u) => u.username === 'ck1_51_hv12')!;
    const hv12Sub = store.submissions.find((s) => s.studentId === hv12User.id)!;

    store.grades = store.grades.filter((g) => g.submissionId !== hv07Sub.id);
    store.grades.push({
      id: 'ai-grade-hv07',
      submissionId: hv07Sub.id,
      graderType: 'ai',
      graderId: null,
      totalScore: 7.0,
      maxScore: 10,
      criteriaScores: [],
      inlineAnnotations: [],
      modelRewrite: '',
      overallFeedback: 'AI pre-grade',
      isReleased: true,
      releasedAt: new Date('2025-10-27T00:00:00Z'),
    });

    // Re-import: must un-release ai-grade-hv07 before inserting teacher grade (no grades_submission_released_uidx violation)
    const insertOverAi = await importLegacyBatches([parsed.batch], { db });
    expect(insertOverAi.totals.grades).toEqual({
      inserted: 1,
      updated: 0,
      skipped: 1,
    });
    const aiGradeRow = store.grades.find((g) => g.id === 'ai-grade-hv07')!;
    expect(aiGradeRow.isReleased).toBe(false);
    expect(aiGradeRow.releasedAt).toBeNull();

    // Now simulate a live LMS teacher editing HV12's grade (graderId !== null) and an updated legacy feedback for HV07 with another released AI grade on HV07 (teacher grade currently unreleased)
    const hv12Grade = store.grades.find(
      (g) => g.submissionId === hv12Sub.id && g.graderType === 'teacher',
    )!;
    hv12Grade.graderId = 'teacher-live-1';
    hv12Grade.overallFeedback = 'Live LMS teacher edit must survive';

    const hv07TeacherGrade = store.grades.find(
      (g) => g.submissionId === hv07Sub.id && g.graderType === 'teacher',
    )!;
    hv07TeacherGrade.isReleased = false;
    hv07TeacherGrade.releasedAt = null;
    aiGradeRow.isReleased = true;
    aiGradeRow.releasedAt = new Date('2025-10-28T00:00:00Z');

    const updatedHtml = CK1_51_PARAGRAPH_HTML.replace(
      'Bài viết có bố cục đoạn rõ ràng, chú ý chia động từ ở ngôi thứ ba số ít và dùng collocation học thuật.',
      'Đã cập nhật nhận xét sau khi phúc khảo.',
    ).replace(
      'Ý mạch lạc, cần kiểm tra lại chính tả trước khi nộp.',
      'Attempt to overwrite live teacher edit',
    );
    const reparsed = parseLegacyResultHtml(updatedHtml);
    expect(reparsed.ok).toBe(true);
    if (!reparsed.ok) return;

    const updateOverAi = await importLegacyBatches([reparsed.batch], { db });
    expect(updateOverAi.totals.grades).toEqual({
      inserted: 0,
      updated: 1,
      skipped: 1,
    });
    const freshAiGrade = store.grades.find((g) => g.id === 'ai-grade-hv07')!;
    const freshHv07Teacher = store.grades.find(
      (g) => g.submissionId === hv07Sub.id && g.graderType === 'teacher',
    )!;
    const freshHv12Teacher = store.grades.find(
      (g) => g.submissionId === hv12Sub.id && g.graderType === 'teacher',
    )!;
    expect(freshAiGrade.isReleased).toBe(false);
    expect(freshAiGrade.releasedAt).toBeNull();
    expect(freshHv07Teacher.isReleased).toBe(true);
    expect(freshHv07Teacher.overallFeedback).toBe(
      'Đã cập nhật nhận xét sau khi phúc khảo.',
    );
    expect(freshHv12Teacher.overallFeedback).toBe(
      'Live LMS teacher edit must survive',
    );
  });

  it('retries join_code collisions via SAVEPOINT without aborting transaction and rolls back atomically on mid-batch failure', async () => {
    const parsed = parseLegacyResultHtml(CK1_51_PARAGRAPH_HTML);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    // 1. Two consecutive JOIN_CODE_TAKEN errors must recover via SAVEPOINT (no 25P02 failure)
    const { db: retryDb, store: retryStore } = createPgMockDb({
      injectJoinCodeCollisions: 2,
    });
    const retryRes = await importLegacyBatches([parsed.batch], { db: retryDb });
    expect(retryRes.totals.classes.inserted).toBe(1);
    expect(retryStore.classes).toHaveLength(1);
    expect(retryStore.grades).toHaveLength(2);

    // 2. Exhausting all join_code attempts throws JOIN_CODE_COLLISION
    const { db: exhaustedDb, store: exhaustedStore } = createPgMockDb({
      injectJoinCodeCollisions: 10,
    });
    await expect(
      importLegacyBatches([parsed.batch], { db: exhaustedDb }),
    ).rejects.toMatchObject({ code: 'JOIN_CODE_COLLISION' });
    expect(exhaustedStore.classes).toHaveLength(0);

    // 3. Mid-batch write failure on student #2 rolls back entire batch (0 rows committed)
    const { db: failDb, store: failStore } = createPgMockDb({
      failOnSubmissionInsertNumber: 2,
    });
    await expect(
      importLegacyBatches([parsed.batch], { db: failDb }),
    ).rejects.toThrow('Injected mid-batch submission write failure');
    expect(failStore.classes).toHaveLength(0);
    expect(failStore.assignments).toHaveLength(0);
    expect(failStore.user).toHaveLength(0);
    expect(failStore.submissions).toHaveLength(0);
    expect(failStore.grades).toHaveLength(0);

    // 4. Pre-write DB guards: COURSE_NOT_FOUND, RUBRIC_NOT_FOUND, DUPLICATE_LEGACY_REF, DATABASE_UNAVAILABLE, CLASS_COURSE_MISMATCH, USER_ROLE_CONFLICT, INVALID_BATCH_DATE
    await expect(
      importLegacyBatches([parsed.batch], { db: null, dryRun: false }),
    ).rejects.toMatchObject({ code: 'DATABASE_UNAVAILABLE' });

    await expect(
      importLegacyBatches([parsed.batch, parsed.batch], { db: retryDb }),
    ).rejects.toMatchObject({ code: 'DUPLICATE_LEGACY_REF' });

    await expect(
      importLegacyBatches([{ ...parsed.batch, batchDate: 'not-a-date' }], {
        db: null,
        dryRun: true,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_BATCH_DATE' });

    const { db: noCourseDb, store: noCourseStore } = createPgMockDb();
    noCourseStore.courses = [];
    await expect(
      importLegacyBatches([parsed.batch], { db: noCourseDb }),
    ).rejects.toMatchObject({ code: 'COURSE_NOT_FOUND' });

    const { db: noRubricDb, store: noRubricStore } = createPgMockDb();
    noRubricStore.rubrics = [];
    await expect(
      importLegacyBatches([parsed.batch], { db: noRubricDb }),
    ).rejects.toMatchObject({ code: 'RUBRIC_NOT_FOUND' });

    const { db: mismatchDb, store: mismatchStore } = createPgMockDb();
    mismatchStore.classes.push({
      id: 'existing-ch-class',
      courseId: 'course-ch',
      code: 'CK1-51',
      name: 'Wrong Course Class',
      joinCode: 'ABCD-EFGH',
      term: '',
      aiDailyQuota: 5,
      isActive: true,
    });
    await expect(
      importLegacyBatches([parsed.batch], { db: mismatchDb }),
    ).rejects.toMatchObject({ code: 'CLASS_COURSE_MISMATCH' });

    const { db: roleConflictDb, store: roleConflictStore } = createPgMockDb();
    roleConflictStore.user.push({
      id: 'teacher-collision',
      name: 'Teacher',
      email: 'teacher@example.com',
      username: 'ck1_51_hv07',
      role: 'teacher',
      preferredLang: 'vi',
      mustChangePassword: false,
    });
    await expect(
      importLegacyBatches([parsed.batch], { db: roleConflictDb }),
    ).rejects.toMatchObject({ code: 'USER_ROLE_CONFLICT' });
  });

  it('reuses classes and students across multiple batches for the same class (8-batch pattern)', async () => {
    const batch1 = parseLegacyResultHtml(CK1_51_PARAGRAPH_HTML);
    const batch2 = parseLegacyResultHtml(
      CK1_51_PARAGRAPH_HTML.replace(
        'ck1-51-paragraph-result-batch-1',
        'ck1-51-paragraph-result-batch-2',
      ).replace('Batch 1', 'Batch 2'),
    );
    expect(batch1.ok && batch2.ok).toBe(true);
    if (!batch1.ok || !batch2.ok) return;

    const { db, store } = createPgMockDb();
    const res = await importLegacyBatches([batch1.batch, batch2.batch], { db });

    expect(res.totals.classes).toEqual({ inserted: 1, updated: 0, skipped: 1 });
    expect(res.totals.assignments).toEqual({
      inserted: 2,
      updated: 0,
      skipped: 0,
    });
    expect(res.totals.users).toEqual({ inserted: 2, updated: 0, skipped: 2 });
    expect(res.totals.enrollments).toEqual({
      inserted: 2,
      updated: 0,
      skipped: 2,
    });
    expect(res.totals.submissions).toEqual({
      inserted: 4,
      updated: 0,
      skipped: 0,
    });
    expect(res.totals.grades).toEqual({ inserted: 4, updated: 0, skipped: 0 });
    expect(store.classes).toHaveLength(1);
    expect(store.user).toHaveLength(2);
    expect(store.class_enrollments).toHaveLength(2);
    expect(store.assignments).toHaveLength(2);
    expect(store.submissions).toHaveLength(4);
    expect(store.grades).toHaveLength(4);
  });

  it('supports dry-run without DATABASE_URL and performs zero DB writes', async () => {
    const baseDir = createTempWorkspace();
    writeFileSync(
      path.join(baseDir, 'ck1-51-result.html'),
      CK1_51_PARAGRAPH_HTML,
      'utf8',
    );
    writeFileSync(
      path.join(baseDir, 'ch35-result.html'),
      CH35_SENTENCE_UPGRADE_HTML,
      'utf8',
    );
    writeFileSync(
      path.join(baseDir, 'dh58a-result.html'),
      DH58A_VSTEP_TASK1_HTML,
      'utf8',
    );

    const dry = await importLegacyFiles({
      inputs: ['.'],
      allowedBaseDir: baseDir,
      dryRun: true,
      db: null,
    });

    expect(dry.dryRun).toBe(true);
    expect(dry.batchesProcessed).toBe(3);
    expect(dry.totalStudents).toBe(4);
    expect(dry.totals.classes.inserted).toBe(3);
    expect(dry.totals.assignments.inserted).toBe(3);
  });
});

// ---------------------------------------------------------------------------
// 5. CLI Runner Tests (--input, --manifest, --dry-run, --json, errors)
// ---------------------------------------------------------------------------

describe('CLI runner scripts/import-legacy-results.ts', () => {
  it('parses CLI flags and runs manifest import idempotently via runLegacyImportCli', async () => {
    expect(
      parseLegacyImportCliArgs([
        '--input',
        'dir1',
        '--manifest=manifest.json',
        '--dry-run',
        '--json',
      ]),
    ).toEqual({
      inputs: ['dir1'],
      manifestPath: 'manifest.json',
      baseDir: undefined,
      dryRun: true,
      json: true,
      help: false,
    });

    const baseDir = createTempWorkspace();
    writeFileSync(
      path.join(baseDir, 'ck1-batch.html'),
      CK1_51_PARAGRAPH_HTML,
      'utf8',
    );
    writeFileSync(
      path.join(baseDir, 'dh58a-batch.html'),
      DH58A_VSTEP_TASK1_HTML,
      'utf8',
    );
    writeFileSync(
      path.join(baseDir, 'manifest.json'),
      JSON.stringify({
        batches: [
          { file: 'ck1-batch.html', status: 'closed' },
          { file: 'dh58a-batch.html', status: 'closed' },
        ],
      }),
      'utf8',
    );

    const { db } = createPgMockDb();
    const out1: string[] = [];
    const err1: string[] = [];

    const code1 = await runLegacyImportCli(
      ['--manifest', 'manifest.json', '--json'],
      {
        db,
        cwd: baseDir,
        stdout: (line) => out1.push(line),
        stderr: (line) => err1.push(line),
      },
    );
    expect(code1).toBe(0);
    expect(err1).toHaveLength(0);
    const json1 = JSON.parse(out1.join('\n'));
    expect(json1.batchesProcessed).toBe(2);
    expect(json1.totals.grades.inserted).toBe(3);

    // Second CLI run -> 0 inserted
    const out2: string[] = [];
    const code2 = await runLegacyImportCli(
      ['--manifest', 'manifest.json', '--json'],
      {
        db,
        cwd: baseDir,
        stdout: (line) => out2.push(line),
        stderr: () => {},
      },
    );
    expect(code2).toBe(0);
    const json2 = JSON.parse(out2.join('\n'));
    expect(json2.totals.grades).toEqual({ inserted: 0, updated: 0, skipped: 3 });

    // Invalid path traversal via CLI returns exit code 1
    const err3: string[] = [];
    const code3 = await runLegacyImportCli(
      ['--input', '../../etc/passwd', '--dry-run'],
      {
        db: null,
        cwd: baseDir,
        stdout: () => {},
        stderr: (line) => err3.push(line),
      },
    );
    expect(code3).toBe(1);
    expect(err3.join('\n')).toContain('PATH_TRAVERSAL');
  });

  it('forwards non-default manifest overrides (with UTF-8 BOM) and rejects invalid manifests and CLI flag mistakes', async () => {
    const baseDir = createTempWorkspace();
    const subDir = path.join(baseDir, 'exports');
    mkdirSync(subDir);

    // HTML file without <meta> tags — relies entirely on manifest overrides
    const minimalHtml = `<!DOCTYPE html><html><body>
      <article class="student-result" data-student-code="HV01" data-student-name="Nguyễn Bảo Châu">
        <div class="essay-content">Practice improves writing skills.</div>
        <div data-criterion="task_response" data-score="2.0" data-max="2.5"></div>
        <div data-criterion="coherence_cohesion" data-score="2.0" data-max="2.5"></div>
        <div data-criterion="lexical_resource" data-score="2.0" data-max="2.5"></div>
        <div data-criterion="grammar_accuracy" data-score="2.0" data-max="2.5"></div>
      </article>
    </body></html>`;
    writeFileSync(path.join(subDir, 'raw.html'), minimalHtml, 'utf8');
    writeFileSync(
      path.join(subDir, 'manifest-bom.json'),
      `\uFEFF${JSON.stringify({
        batches: [
          {
            file: 'raw.html',
            legacyRef: 'ck1-51-override-batch',
            classCode: 'CK1-51',
            rubricCode: 'paragraph',
            title: 'Manifest Override Title',
            status: 'open',
            batchDate: '2025-11-10T10:00:00Z',
          },
        ],
      })}`,
      'utf8',
    );

    const { db, store } = createPgMockDb();
    const out: string[] = [];
    const code = await runLegacyImportCli(
      [
        '--base-dir',
        'exports',
        '--manifest',
        'exports/manifest-bom.json',
        '--json',
      ],
      {
        db,
        cwd: baseDir,
        stdout: (line) => out.push(line),
        stderr: () => {},
      },
    );
    expect(code).toBe(0);
    expect(store.assignments).toHaveLength(1);
    expect(store.assignments[0]).toMatchObject({
      legacyRef: 'ck1-51-override-batch',
      title: 'Manifest Override Title',
      status: 'open',
    });

    // Negative manifest checks: invalid JSON, invalid schema, duplicate file, and manifest path traversal
    writeFileSync(path.join(baseDir, 'bad.json'), '{invalid', 'utf8');
    expect(() =>
      collectLegacyInputSpecs({ manifestPath: 'bad.json', allowedBaseDir: baseDir }),
    ).toThrowError(LegacyImportError);

    writeFileSync(
      path.join(baseDir, 'empty-batches.json'),
      JSON.stringify({ batches: [] }),
      'utf8',
    );
    expect(() =>
      collectLegacyInputSpecs({
        manifestPath: 'empty-batches.json',
        allowedBaseDir: baseDir,
      }),
    ).toThrowError(LegacyImportError);

    writeFileSync(
      path.join(subDir, 'dup.json'),
      JSON.stringify({
        batches: [{ file: 'raw.html' }, { file: 'raw.html' }],
      }),
      'utf8',
    );
    try {
      collectLegacyInputSpecs({
        manifestPath: 'exports/dup.json',
        allowedBaseDir: baseDir,
      });
      expect.unreachable('Expected DUPLICATE_MANIFEST_FILE');
    } catch (err) {
      expect((err as LegacyImportError).code).toBe('DUPLICATE_MANIFEST_FILE');
    }

    writeFileSync(
      path.join(subDir, 'escape.json'),
      JSON.stringify({
        batches: [{ file: '../../etc/passwd' }],
      }),
      'utf8',
    );
    try {
      collectLegacyInputSpecs({
        manifestPath: 'escape.json',
        allowedBaseDir: subDir,
      });
      expect.unreachable('Expected PATH_TRAVERSAL');
    } catch (err) {
      expect((err as LegacyImportError).code).toBe('PATH_TRAVERSAL');
    }

    // CLI flag validation: reject duplicate --manifest / --base-dir and "--input -h"
    expect(() => parseLegacyImportCliArgs(['--input', '-h'])).toThrowError(
      LegacyImportError,
    );
    expect(() =>
      parseLegacyImportCliArgs(['--manifest', 'a.json', '--manifest', 'b.json']),
    ).toThrowError(LegacyImportError);
    expect(() =>
      parseLegacyImportCliArgs(['--base-dir', 'a', '--base-dir', 'b']),
    ).toThrowError(LegacyImportError);
  });
});
