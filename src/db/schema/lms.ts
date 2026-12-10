import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { user } from './auth';

export type AssignmentStatus = 'draft' | 'open' | 'closed';

export const LESSON_ACCESS_SCOPES = ['public', 'course', 'restricted'] as const;

export type LessonAccessScope = (typeof LESSON_ACCESS_SCOPES)[number];

export type LessonResourceType =
  | 'handbook'
  | 'lesson'
  | 'review-test'
  | 'mock-test'
  | 'guide'
  | 'practice'
  | 'speaking'
  | 'library';

export type SubmissionStatus =
  'draft' | 'submitted' | 'ai_graded' | 'teacher_reviewed' | 'released';

export type GraderType = 'ai' | 'teacher';

export const AI_PROVIDER_NAMES = ['gemini', 'openai', 'anthropic'] as const;

export type AiProviderName = (typeof AI_PROVIDER_NAMES)[number];

export const RUBRIC_ERROR_COLORS = [
  'red',
  'amber',
  'violet',
  'rose',
  'sky',
  'orange',
  'indigo',
  'emerald',
] as const;

export type RubricErrorColor = (typeof RUBRIC_ERROR_COLORS)[number];

export interface RubricCriterion {
  key: string;
  label: string;
  labelVi: string;
  max: number;
  description: string;
  descriptionVi: string;
}

export interface RubricErrorCode {
  code: string;
  label: string;
  labelVi: string;
  description: string;
  descriptionVi: string;
  color: RubricErrorColor;
}

export interface CriterionScore {
  key: string;
  label: string;
  score: number;
  max: number;
  comment?: string;
}

export interface InlineAnnotation {
  id: string;
  start: number;
  end: number;
  quote: string;
  errorCode: string;
  comment: string;
  suggestion: string;
}

export interface AssignmentPromptConfig {
  instructions?: string;
  instructionsVi?: string;
  prompt?: string;
  minWords?: number;
  maxWords?: number;
  aiInstantRelease?: boolean;
  metadata?: Record<string, unknown>;
}

export interface SubmissionPracticeState {
  activeStepIndex: number;
  stepElapsedSec: Record<string, number>;
}

export interface SubmissionContent {
  text?: string;
  title?: string;
  sections?: Record<string, string>;
  practiceState?: SubmissionPracticeState;
}

export interface SubmissionPasteEvent {
  at: string;
  chars: number;
  blocked: boolean;
}

export interface SubmissionTelemetry {
  tabSwitches: number;
  pasteEvents: SubmissionPasteEvent[];
}

export const courses = pgTable(
  'courses',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    titleVi: text('title_vi').notNull(),
    titleEn: text('title_en').notNull(),
    level: text('level').notNull(),
    isPublic: boolean('is_public').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index('courses_sort_order_idx').on(table.sortOrder)],
);

export const classes = pgTable(
  'classes',
  {
    id: text('id').primaryKey(),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'restrict' }),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    joinCode: text('join_code').notNull().unique(),
    term: text('term').notNull().default(''),
    aiDailyQuota: integer('ai_daily_quota').notNull().default(5),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('classes_course_id_idx').on(table.courseId),
    check('classes_ai_daily_quota_check', sql`${table.aiDailyQuota} >= 0`),
  ],
);

export const classTeachers = pgTable(
  'class_teachers',
  {
    classId: text('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    assignedAt: timestamp('assigned_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.classId, table.teacherId] }),
    index('class_teachers_teacher_id_idx').on(table.teacherId),
  ],
);

export const classEnrollments = pgTable(
  'class_enrollments',
  {
    id: text('id').primaryKey(),
    classId: text('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    studentCodeInClass: text('student_code_in_class').notNull(),
    status: text('status').notNull().default('active'),
    joinedAt: timestamp('joined_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('class_enrollments_class_user_uidx').on(
      table.classId,
      table.userId,
    ),
    index('class_enrollments_user_id_idx').on(table.userId),
    index('class_enrollments_class_id_idx').on(table.classId),
    check(
      'class_enrollments_status_check',
      sql`${table.status} IN ('active', 'dropped')`,
    ),
  ],
);

export const rubrics = pgTable(
  'rubrics',
  {
    id: text('id').primaryKey(),
    code: text('code').notNull().unique(),
    title: text('title').notNull(),
    maxScore: numeric('max_score', {
      precision: 5,
      scale: 2,
      mode: 'number',
    }).notNull(),
    criteria: jsonb('criteria').$type<RubricCriterion[]>().notNull(),
    errorCodes: jsonb('error_codes').$type<RubricErrorCode[]>().notNull(),
    aiSystemPrompt: text('ai_system_prompt').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [check('rubrics_max_score_check', sql`${table.maxScore} > 0`)],
);

export const assignments = pgTable(
  'assignments',
  {
    id: text('id').primaryKey(),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'restrict' }),
    classId: text('class_id').references(() => classes.id, {
      onDelete: 'restrict',
    }),
    rubricId: text('rubric_id')
      .notNull()
      .references(() => rubrics.id, { onDelete: 'restrict' }),
    moduleType: text('module_type').notNull(),
    title: text('title').notNull(),
    promptConfig: jsonb('prompt_config')
      .$type<AssignmentPromptConfig>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    timeLimitSec: integer('time_limit_sec'),
    allowRevision: boolean('allow_revision').notNull().default(false),
    maxAttempts: integer('max_attempts').notNull().default(1),
    strictMode: boolean('strict_mode').notNull().default(false),
    blockPaste: boolean('block_paste').notNull().default(false),
    status: text('status').$type<AssignmentStatus>().notNull().default('draft'),
    legacyRef: text('legacy_ref').unique(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('assignments_course_id_idx').on(table.courseId),
    index('assignments_class_id_idx').on(table.classId),
    index('assignments_rubric_id_idx').on(table.rubricId),
    index('assignments_status_idx').on(table.status),
    index('assignments_class_status_idx').on(table.classId, table.status),
    check(
      'assignments_module_type_check',
      sql`btrim(${table.moduleType}) <> ''`,
    ),
    check(
      'assignments_status_check',
      sql`${table.status} IN ('draft', 'open', 'closed')`,
    ),
    check('assignments_max_attempts_check', sql`${table.maxAttempts} >= 1`),
    check(
      'assignments_time_limit_sec_check',
      sql`${table.timeLimitSec} IS NULL OR ${table.timeLimitSec} > 0`,
    ),
  ],
);

export const submissions = pgTable(
  'submissions',
  {
    id: text('id').primaryKey(),
    assignmentId: text('assignment_id')
      .notNull()
      .references(() => assignments.id, { onDelete: 'restrict' }),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    classId: text('class_id').references(() => classes.id, {
      onDelete: 'set null',
    }),
    attemptNo: integer('attempt_no').notNull().default(1),
    content: jsonb('content')
      .$type<SubmissionContent>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    wordCount: integer('word_count').notNull().default(0),
    durationSec: integer('duration_sec').notNull().default(0),
    telemetry: jsonb('telemetry')
      .$type<SubmissionTelemetry>()
      .notNull()
      .default(sql`'{"tabSwitches":0,"pasteEvents":[]}'::jsonb`),
    isFlagged: boolean('is_flagged').notNull().default(false),
    status: text('status').$type<SubmissionStatus>().notNull().default('draft'),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('submissions_assignment_student_attempt_uidx').on(
      table.assignmentId,
      table.studentId,
      table.attemptNo,
    ),
    index('submissions_assignment_id_idx').on(table.assignmentId),
    index('submissions_student_id_idx').on(table.studentId),
    index('submissions_class_id_idx').on(table.classId),
    index('submissions_status_idx').on(table.status),
    index('submissions_class_status_idx').on(table.classId, table.status),
    index('submissions_assignment_status_idx').on(
      table.assignmentId,
      table.status,
    ),
    index('submissions_student_status_idx').on(table.studentId, table.status),
    index('submissions_class_flagged_idx')
      .on(table.classId, table.isFlagged)
      .where(sql`${table.isFlagged} = true`),
    check('submissions_attempt_no_check', sql`${table.attemptNo} >= 1`),
    check('submissions_word_count_check', sql`${table.wordCount} >= 0`),
    check('submissions_duration_sec_check', sql`${table.durationSec} >= 0`),
    check(
      'submissions_status_check',
      sql`${table.status} IN ('draft', 'submitted', 'ai_graded', 'teacher_reviewed', 'released')`,
    ),
    check(
      'submissions_submitted_at_check',
      sql`(${table.status} = 'draft' AND ${table.submittedAt} IS NULL) OR (${table.status} <> 'draft' AND ${table.submittedAt} IS NOT NULL)`,
    ),
  ],
);

export const grades = pgTable(
  'grades',
  {
    id: text('id').primaryKey(),
    submissionId: text('submission_id')
      .notNull()
      .references(() => submissions.id, { onDelete: 'cascade' }),
    graderType: text('grader_type').$type<GraderType>().notNull(),
    graderId: text('grader_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    totalScore: numeric('total_score', {
      precision: 5,
      scale: 2,
      mode: 'number',
    }).notNull(),
    maxScore: numeric('max_score', {
      precision: 5,
      scale: 2,
      mode: 'number',
    }).notNull(),
    criteriaScores: jsonb('criteria_scores')
      .$type<CriterionScore[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    inlineAnnotations: jsonb('inline_annotations')
      .$type<InlineAnnotation[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    modelRewrite: text('model_rewrite').notNull().default(''),
    overallFeedback: text('overall_feedback').notNull().default(''),
    isReleased: boolean('is_released').notNull().default(false),
    releasedAt: timestamp('released_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('grades_submission_grader_type_uidx').on(
      table.submissionId,
      table.graderType,
    ),
    uniqueIndex('grades_submission_released_uidx')
      .on(table.submissionId)
      .where(sql`${table.isReleased} = true`),
    index('grades_submission_id_idx').on(table.submissionId),
    index('grades_grader_id_idx').on(table.graderId),
    index('grades_submission_released_idx').on(
      table.submissionId,
      table.isReleased,
    ),
    check(
      'grades_grader_type_check',
      sql`${table.graderType} IN ('ai', 'teacher')`,
    ),
    check(
      'grades_ai_grader_id_check',
      sql`${table.graderType} <> 'ai' OR ${table.graderId} IS NULL`,
    ),
    check('grades_max_score_check', sql`${table.maxScore} > 0`),
    check(
      'grades_total_score_check',
      sql`${table.totalScore} >= 0 AND ${table.totalScore} <= ${table.maxScore}`,
    ),
    check(
      'grades_released_at_check',
      sql`(${table.isReleased} = false AND ${table.releasedAt} IS NULL) OR (${table.isReleased} = true AND ${table.releasedAt} IS NOT NULL)`,
    ),
  ],
);

export const aiUsageLogs = pgTable(
  'ai_usage_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    classId: text('class_id').references(() => classes.id, {
      onDelete: 'set null',
    }),
    submissionId: text('submission_id').references(() => submissions.id, {
      onDelete: 'set null',
    }),
    provider: text('provider').$type<AiProviderName>().notNull(),
    model: text('model').notNull().default(''),
    tokensUsed: integer('tokens_used').notNull().default(0),
    promptTokens: integer('prompt_tokens'),
    completionTokens: integer('completion_tokens'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('ai_usage_logs_user_class_created_idx').on(
      table.userId,
      table.classId,
      table.createdAt,
    ),
    index('ai_usage_logs_submission_id_idx').on(table.submissionId),
    index('ai_usage_logs_created_at_idx').on(table.createdAt),
    check(
      'ai_usage_logs_provider_check',
      sql`${table.provider} IN ('gemini', 'openai', 'anthropic')`,
    ),
    check('ai_usage_logs_tokens_used_check', sql`${table.tokensUsed} >= 0`),
    check(
      'ai_usage_logs_prompt_tokens_check',
      sql`${table.promptTokens} IS NULL OR ${table.promptTokens} >= 0`,
    ),
    check(
      'ai_usage_logs_completion_tokens_check',
      sql`${table.completionTokens} IS NULL OR ${table.completionTokens} >= 0`,
    ),
  ],
);

export const lessons = pgTable(
  'lessons',
  {
    id: text('id').primaryKey(),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'restrict' }),
    slug: text('slug').notNull().unique(),
    type: text('type').$type<LessonResourceType>().notNull().default('lesson'),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    unit: text('unit'),
    url: text('url').notNull(),
    accessScope: text('access_scope')
      .$type<LessonAccessScope>()
      .notNull()
      .default('course'),
    allowedCourseSlugs: jsonb('allowed_course_slugs')
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('lessons_course_id_idx').on(table.courseId),
    index('lessons_sort_order_idx').on(table.sortOrder),
    index('lessons_access_scope_idx').on(table.accessScope),
    check(
      'lessons_type_check',
      sql`${table.type} IN ('handbook', 'lesson', 'review-test', 'mock-test', 'guide', 'practice', 'speaking', 'library')`,
    ),
    check(
      'lessons_access_scope_check',
      sql`${table.accessScope} IN ('public', 'course', 'restricted')`,
    ),
    check('lessons_title_check', sql`btrim(${table.title}) <> ''`),
    check('lessons_url_check', sql`btrim(${table.url}) <> ''`),
  ],
);

export const lessonClassAccess = pgTable(
  'lesson_class_access',
  {
    lessonId: text('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    classId: text('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    grantedAt: timestamp('granted_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.lessonId, table.classId] }),
    index('lesson_class_access_class_id_idx').on(table.classId),
  ],
);

export const lessonUserAccess = pgTable(
  'lesson_user_access',
  {
    lessonId: text('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    grantedAt: timestamp('granted_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.lessonId, table.userId] }),
    index('lesson_user_access_user_id_idx').on(table.userId),
  ],
);

export const systemSettings = pgTable(
  'system_settings',
  {
    key: text('key').primaryKey(),
    value: jsonb('value')
      .$type<unknown>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    updatedBy: text('updated_by').references(() => user.id, {
      onDelete: 'set null',
    }),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'system_settings_key_check',
      sql`char_length(${table.key}) BETWEEN 1 AND 64 AND ${table.key} ~ '^[a-z][a-z0-9_.]*$'`,
    ),
    check(
      'system_settings_value_size_check',
      sql`octet_length(${table.value}::text) <= 8192`,
    ),
  ],
);
