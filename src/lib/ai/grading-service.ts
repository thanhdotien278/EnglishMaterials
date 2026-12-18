import { randomUUID } from 'node:crypto';
import { and, count, eq, gte, isNull, lt, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import {
  aiUsageLogs,
  assignments,
  classes,
  grades,
  rubrics,
  submissions,
  type AssignmentPromptConfig,
  type CriterionScore,
  type GraderType,
  type InlineAnnotation,
  type RubricCriterion,
  type RubricErrorCode,
  type SubmissionContent,
  type SubmissionStatus,
} from '@/db/schema';
import {
  aiGradeRequestSchema,
  buildAiGradingMessages,
  DEFAULT_AI_DAILY_QUOTA,
  evaluateDailyQuota,
  getAiGradingErrorMessages,
  getDailyQuotaWindow,
  parseAiGradeOutput,
  type AiGradeSuccessData,
  type BilingualMessage,
  type DailyQuotaWindow,
} from '@/lib/ai/grading';
import {
  AiProviderError,
  createAiGradingProvider,
  isAiProviderError,
  RECOMMENDED_AI_MODELS,
  type AiGenerateGradeOutput,
  type AiGradingProvider,
  type CreateAiGradingProviderOptions,
} from '@/lib/ai/provider';
import {
  getRuntimeAiConfig,
  type ResolvedAiRuntimeConfig,
} from '@/lib/ai/runtime-config';
import { isStudentEnrolledInClassInDb } from '@/lib/classes/enrollments';
import { isTeacherAssignedToClassInDb } from '@/lib/classes/queries';
import { roundScore, type GradingValidationIssue } from '@/lib/grading/rubric';
import { STANDARD_ERROR_CODES } from '@/lib/grading/rubrics-catalog';
import {
  extractSubmissionEssayText,
  type TeacherGradeRecord,
} from '@/lib/grading/workspace';
import type { AuthenticatedRole } from '@/lib/rbac-policy';

export type { AiGradeSuccessData };

export type GradeSubmissionWithAiResult =
  | { ok: true; data: AiGradeSuccessData }
  | {
      ok: false;
      status: 400 | 403 | 404 | 409 | 429 | 502 | 503 | 504;
      code: string;
      messages: BilingualMessage;
      quota?: number | null;
      used?: number;
      remaining?: number | null;
      retryAfterSec?: number;
      issues?: GradingValidationIssue[];
    };

export interface GradeSubmissionWithAiDeps {
  provider?: AiGradingProvider;
  createProvider?: (
    options?: CreateAiGradingProviderOptions,
  ) => AiGradingProvider;
  getAiConfig?: () => Promise<ResolvedAiRuntimeConfig>;
  now?: () => Date;
  isStudentEnrolled?: (userId: string, classId: string) => Promise<boolean>;
  isTeacherAssigned?: (userId: string, classId: string) => Promise<boolean>;
}

interface TargetSubmissionRow {
  submissionId: string;
  assignmentId: string;
  studentId: string;
  submissionClassId: string | null;
  submissionStatus: SubmissionStatus;
  content: SubmissionContent | null;
  assignmentTitle: string;
  assignmentClassId: string | null;
  moduleType: string;
  promptConfig: AssignmentPromptConfig | null;
  rubricId: string;
  rubricCode: string;
  rubricTitle: string;
  rubricMaxScore: number | string;
  rubricCriteria: RubricCriterion[] | null;
  rubricErrorCodes: RubricErrorCode[] | null;
  rubricAiSystemPrompt: string | null;
  classAiDailyQuota: number | null;
}

interface RawGradeRow {
  id: string;
  submissionId: string;
  graderType: GraderType;
  totalScore: number | string;
  maxScore: number | string;
  criteriaScores: CriterionScore[] | null;
  inlineAnnotations: InlineAnnotation[] | null;
  modelRewrite: string | null;
  overallFeedback: string | null;
  isReleased: boolean;
  releasedAt: Date | string | null;
  updatedAt: Date | string;
}

function sanitizePromptConfig(raw: unknown): AssignmentPromptConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  return raw as AssignmentPromptConfig;
}

function toNullableIso(value: Date | string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  return value instanceof Date ? value.toISOString() : String(value);
}

function toRequiredIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function mapGradeRow(
  row: RawGradeRow,
  fallbackMaxScore: number,
): TeacherGradeRecord {
  const maxRaw = Number(row.maxScore);
  const totalRaw = Number(row.totalScore);
  return {
    id: row.id,
    graderType: row.graderType,
    totalScore: roundScore(Number.isFinite(totalRaw) ? totalRaw : 0, 2),
    maxScore: roundScore(
      Number.isFinite(maxRaw) && maxRaw > 0 ? maxRaw : fallbackMaxScore,
      2,
    ),
    criteriaScores: Array.isArray(row.criteriaScores) ? row.criteriaScores : [],
    inlineAnnotations: Array.isArray(row.inlineAnnotations)
      ? row.inlineAnnotations
      : [],
    modelRewrite: typeof row.modelRewrite === 'string' ? row.modelRewrite : '',
    overallFeedback:
      typeof row.overallFeedback === 'string' ? row.overallFeedback : '',
    isReleased: Boolean(row.isReleased),
    releasedAt: toNullableIso(row.releasedAt),
    updatedAt: toRequiredIso(row.updatedAt),
  };
}

function fail(
  status: 400 | 403 | 404 | 409 | 429 | 502 | 503 | 504,
  code: string,
  extra: {
    quota?: number | null;
    used?: number;
    remaining?: number | null;
    retryAfterSec?: number;
    issues?: GradingValidationIssue[];
  } = {},
): GradeSubmissionWithAiResult {
  return {
    ok: false,
    status,
    code,
    messages: getAiGradingErrorMessages(
      code,
      typeof extra.quota === 'number' ? extra.quota : undefined,
    ),
    ...extra,
  };
}

type DbInstance = NonNullable<ReturnType<typeof getDb>>;
type DbExecutor = Pick<DbInstance, 'select'>;

interface ReservedAiUsage {
  logId: string;
  usedAfterInsert: number;
  dailyQuota: number;
}

function resolveLoggedTokensUsed(aiResponse: AiGenerateGradeOutput): number {
  return typeof aiResponse.tokensUsed === 'number' &&
    Number.isFinite(aiResponse.tokensUsed) &&
    aiResponse.tokensUsed >= 0
    ? Math.trunc(aiResponse.tokensUsed)
    : Math.max(
        0,
        (aiResponse.promptTokens ?? 0) + (aiResponse.completionTokens ?? 0),
      );
}

async function updateReservedUsage(
  executor: Pick<DbInstance, 'update'>,
  logId: string,
  aiResponse: AiGenerateGradeOutput,
): Promise<void> {
  await executor
    .update(aiUsageLogs)
    .set({
      provider: aiResponse.provider,
      model: aiResponse.model,
      tokensUsed: resolveLoggedTokensUsed(aiResponse),
      promptTokens: aiResponse.promptTokens,
      completionTokens: aiResponse.completionTokens,
    })
    .where(eq(aiUsageLogs.id, logId));
}

async function refundReservedUsage(
  db: Pick<DbInstance, 'delete'>,
  logId: string,
): Promise<void> {
  try {
    await db.delete(aiUsageLogs).where(eq(aiUsageLogs.id, logId));
  } catch (refundError) {
    console.error(
      '[ai-grading] Failed to refund reserved AI usage log:',
      refundError,
    );
  }
}

async function countUsageInWindow(
  executor: DbExecutor,
  userId: string,
  classId: string | null,
  window: DailyQuotaWindow,
): Promise<number> {
  const rows = await executor
    .select({ total: count() })
    .from(aiUsageLogs)
    .where(
      and(
        eq(aiUsageLogs.userId, userId),
        classId
          ? eq(aiUsageLogs.classId, classId)
          : isNull(aiUsageLogs.classId),
        gte(aiUsageLogs.createdAt, window.start),
        lt(aiUsageLogs.createdAt, window.end),
      ),
    );
  const rawCount = rows[0]?.total ?? 0;
  return Number(rawCount) || 0;
}

/**
 * Runs server-side AI pre-grading or instant-release grading for a submission.
 * External AI network calls happen outside `db.transaction`; student quota is
 * reserved atomically before calling the provider and finalized/refunded afterward.
 */
export async function gradeSubmissionWithAi(
  actor: { id: string; role: AuthenticatedRole },
  rawInput: unknown,
  deps: GradeSubmissionWithAiDeps = {},
): Promise<GradeSubmissionWithAiResult> {
  if (!actor || typeof actor.id !== 'string' || !actor.id.trim()) {
    return fail(403, 'FORBIDDEN');
  }

  const parsedInput = aiGradeRequestSchema.safeParse(rawInput);
  if (!parsedInput.success) {
    return fail(400, 'VALIDATION_ERROR', {
      issues: parsedInput.error.issues.map((issue) => ({
        code: 'SCHEMA_INVALID',
        path:
          issue.path.length > 0 ? issue.path.map(String).join('.') : 'input',
        message: issue.message,
      })),
    });
  }

  const {
    submissionId,
    provider: requestedProvider,
    model: requestedModel,
  } = parsedInput.data;

  const hasModelOverride =
    requestedProvider !== undefined || requestedModel !== undefined;

  if (hasModelOverride && actor.role !== 'admin' && actor.role !== 'teacher') {
    return fail(403, 'FORBIDDEN');
  }

  const db = getDb();
  if (!db) {
    return fail(503, 'DATABASE_UNAVAILABLE');
  }

  const getNow = deps.now ?? (() => new Date());

  let target: TargetSubmissionRow | undefined;
  let effectiveClassId: string | null = null;
  let dailyQuota = DEFAULT_AI_DAILY_QUOTA;

  try {
    const rows = (await db
      .select({
        submissionId: submissions.id,
        assignmentId: submissions.assignmentId,
        studentId: submissions.studentId,
        submissionClassId: submissions.classId,
        submissionStatus: submissions.status,
        content: submissions.content,
        assignmentTitle: assignments.title,
        assignmentClassId: assignments.classId,
        moduleType: assignments.moduleType,
        promptConfig: assignments.promptConfig,
        rubricId: rubrics.id,
        rubricCode: rubrics.code,
        rubricTitle: rubrics.title,
        rubricMaxScore: rubrics.maxScore,
        rubricCriteria: rubrics.criteria,
        rubricErrorCodes: rubrics.errorCodes,
        rubricAiSystemPrompt: rubrics.aiSystemPrompt,
        classAiDailyQuota: classes.aiDailyQuota,
      })
      .from(submissions)
      .innerJoin(assignments, eq(submissions.assignmentId, assignments.id))
      .innerJoin(rubrics, eq(assignments.rubricId, rubrics.id))
      .leftJoin(
        classes,
        sql`${classes.id} = COALESCE(${submissions.classId}, ${assignments.classId})`,
      )
      .where(eq(submissions.id, submissionId))
      .limit(1)) as TargetSubmissionRow[];

    target = rows[0];
    if (!target) {
      return fail(404, 'SUBMISSION_NOT_FOUND');
    }
    const expectedRubricId = target.rubricId;

    effectiveClassId =
      target.submissionClassId ?? target.assignmentClassId ?? null;
    dailyQuota =
      typeof target.classAiDailyQuota === 'number'
        ? target.classAiDailyQuota
        : DEFAULT_AI_DAILY_QUOTA;

    if (actor.role === 'student') {
      if (target.studentId !== actor.id) {
        return fail(403, 'FORBIDDEN');
      }
      if (effectiveClassId) {
        const isEnrolled = await (
          deps.isStudentEnrolled ?? isStudentEnrolledInClassInDb
        )(actor.id, effectiveClassId);
        if (!isEnrolled) {
          return fail(403, 'FORBIDDEN');
        }
      }
    } else if (actor.role === 'teacher') {
      if (!effectiveClassId) {
        return fail(403, 'FORBIDDEN');
      }
      const isAssigned = await (
        deps.isTeacherAssigned ?? isTeacherAssignedToClassInDb
      )(actor.id, effectiveClassId);
      if (!isAssigned) {
        return fail(403, 'FORBIDDEN');
      }
    } else if (actor.role !== 'admin') {
      return fail(403, 'FORBIDDEN');
    }

    if (target.submissionStatus === 'draft') {
      return fail(400, 'SUBMISSION_DRAFT');
    }

    const { essayText, essayTitle } = extractSubmissionEssayText(
      target.content,
    );
    if (!essayText.trim()) {
      return fail(400, 'SUBMISSION_EMPTY');
    }

    const teacherGradeRows = await db
      .select({ id: grades.id, isReleased: grades.isReleased })
      .from(grades)
      .where(
        and(
          eq(grades.submissionId, target.submissionId),
          eq(grades.graderType, 'teacher'),
        ),
      )
      .limit(1);

    if (
      actor.role === 'student' &&
      (teacherGradeRows.length > 0 ||
        target.submissionStatus === 'teacher_reviewed')
    ) {
      return fail(409, 'ALREADY_GRADED_BY_TEACHER');
    }

    if (actor.role === 'student') {
      const now = getNow();
      const window = getDailyQuotaWindow(now);
      const usedToday = await countUsageInWindow(
        db,
        actor.id,
        effectiveClassId,
        window,
      );
      const preQuota = evaluateDailyQuota({
        role: actor.role,
        usedToday,
        dailyQuota,
        now,
      });
      if (!preQuota.allowed) {
        return fail(429, 'AI_QUOTA_EXCEEDED', {
          quota: preQuota.quota,
          used: preQuota.used,
          remaining: preQuota.remaining,
          retryAfterSec: preQuota.retryAfterSec,
        });
      }
    }

    // Resolve AI provider and call external network API strictly outside db.transaction.
    let provider: AiGradingProvider;
    try {
      if (deps.provider) {
        provider = deps.provider;
      } else {
        const runtimeAi = await (deps.getAiConfig ?? getRuntimeAiConfig)();
        if (
          requestedProvider === undefined &&
          !runtimeAi.hasDbActiveProviderOverride &&
          runtimeAi.invalidEnvProvider
        ) {
          throw new AiProviderError(
            'AI_PROVIDER_UNCONFIGURED',
            503,
            `Unsupported AI_PROVIDER "${runtimeAi.invalidEnvProvider}".`,
          );
        }
        const effectiveProvider = requestedProvider ?? runtimeAi.activeProvider;
        const providerCfg = runtimeAi.providers[effectiveProvider];

        if (actor.role === 'teacher' && hasModelOverride) {
          if (providerCfg.keySource === 'none') {
            return fail(403, 'FORBIDDEN');
          }
          if (
            requestedModel !== undefined &&
            requestedModel !== providerCfg.model &&
            !(
              RECOMMENDED_AI_MODELS[effectiveProvider] as readonly string[]
            ).includes(requestedModel)
          ) {
            return fail(403, 'FORBIDDEN');
          }
        }

        const useDirectDefaults =
          !runtimeAi.hasDbOverrides &&
          requestedProvider === undefined &&
          requestedModel === undefined;

        const providerOptions: CreateAiGradingProviderOptions | undefined =
          useDirectDefaults
            ? undefined
            : {
                provider: effectiveProvider,
                model: requestedModel ?? providerCfg.model,
                ...(providerCfg.apiKey ? { apiKey: providerCfg.apiKey } : {}),
              };

        provider = deps.createProvider
          ? deps.createProvider(providerOptions)
          : createAiGradingProvider(providerOptions);
      }
    } catch (error) {
      if (isAiProviderError(error)) {
        return fail(error.status, error.code);
      }
      return fail(503, 'AI_PROVIDER_UNCONFIGURED');
    }

    const rubricDef = {
      title: target.rubricTitle,
      maxScore: Number(target.rubricMaxScore) || 10,
      criteria: Array.isArray(target.rubricCriteria)
        ? target.rubricCriteria
        : [],
      errorCodes:
        Array.isArray(target.rubricErrorCodes) &&
        target.rubricErrorCodes.length > 0
          ? target.rubricErrorCodes
          : [...STANDARD_ERROR_CODES],
      aiSystemPrompt:
        typeof target.rubricAiSystemPrompt === 'string'
          ? target.rubricAiSystemPrompt
          : '',
    };

    const messages = buildAiGradingMessages({
      rubric: rubricDef,
      assignmentTitle: target.assignmentTitle,
      moduleType: target.moduleType,
      promptConfig: sanitizePromptConfig(target.promptConfig),
      essayText,
      essayTitle,
    });

    // Reserve student quota atomically before calling the external provider to prevent concurrent bypass.
    let reservation: ReservedAiUsage | null = null;
    if (actor.role === 'student') {
      const reserveResult = await db.transaction<
        | { ok: true; reservation: ReservedAiUsage }
        | { ok: false; result: GradeSubmissionWithAiResult }
      >(async (tx) => {
        await tx.execute(
          sql`SELECT 1 FROM submissions WHERE id = ${submissionId} FOR UPDATE`,
        );

        const reserveRows = (await tx
          .select({
            submissionId: submissions.id,
            submissionStatus: submissions.status,
            submissionClassId: submissions.classId,
            assignmentClassId: assignments.classId,
            rubricId: assignments.rubricId,
            classAiDailyQuota: classes.aiDailyQuota,
          })
          .from(submissions)
          .innerJoin(assignments, eq(submissions.assignmentId, assignments.id))
          .leftJoin(
            classes,
            sql`${classes.id} = COALESCE(${submissions.classId}, ${assignments.classId})`,
          )
          .where(eq(submissions.id, submissionId))
          .limit(1)) as Array<{
          submissionId: string;
          submissionStatus: SubmissionStatus;
          submissionClassId: string | null;
          assignmentClassId: string | null;
          rubricId: string;
          classAiDailyQuota: number | null;
        }>;

        const reserveTarget = reserveRows[0];
        if (!reserveTarget) {
          return { ok: false, result: fail(404, 'SUBMISSION_NOT_FOUND') };
        }
        if (reserveTarget.submissionStatus === 'draft') {
          return { ok: false, result: fail(400, 'SUBMISSION_DRAFT') };
        }
        if (
          reserveTarget.rubricId &&
          reserveTarget.rubricId !== expectedRubricId
        ) {
          return { ok: false, result: fail(409, 'STALE_SUBMISSION_STATE') };
        }

        const reserveTeacherGrades = await tx
          .select({ id: grades.id })
          .from(grades)
          .where(
            and(
              eq(grades.submissionId, reserveTarget.submissionId),
              eq(grades.graderType, 'teacher'),
            ),
          );

        if (
          reserveTeacherGrades.length > 0 ||
          reserveTarget.submissionStatus === 'teacher_reviewed'
        ) {
          return {
            ok: false,
            result: fail(409, 'ALREADY_GRADED_BY_TEACHER'),
          };
        }

        const reserveEffectiveClassId =
          reserveTarget.submissionClassId ??
          reserveTarget.assignmentClassId ??
          null;
        const reserveDailyQuota =
          typeof reserveTarget.classAiDailyQuota === 'number'
            ? reserveTarget.classAiDailyQuota
            : DEFAULT_AI_DAILY_QUOTA;

        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtext(${`ai_quota:${actor.id}`}), hashtext(${reserveEffectiveClassId ?? '__no_class__'}))`,
        );

        const reserveNow = getNow();
        const reserveWindow = getDailyQuotaWindow(reserveNow);
        const usedToday = await countUsageInWindow(
          tx,
          actor.id,
          reserveEffectiveClassId,
          reserveWindow,
        );
        const quotaDecision = evaluateDailyQuota({
          role: actor.role,
          usedToday,
          dailyQuota: reserveDailyQuota,
          now: reserveNow,
        });
        if (!quotaDecision.allowed) {
          return {
            ok: false,
            result: fail(429, 'AI_QUOTA_EXCEEDED', {
              quota: quotaDecision.quota,
              used: quotaDecision.used,
              remaining: quotaDecision.remaining,
              retryAfterSec: quotaDecision.retryAfterSec,
            }),
          };
        }

        const logId = randomUUID();
        await tx.insert(aiUsageLogs).values({
          id: logId,
          userId: actor.id,
          classId: reserveEffectiveClassId,
          submissionId: reserveTarget.submissionId,
          provider: provider.name,
          model: provider.model,
          tokensUsed: 0,
          promptTokens: null,
          completionTokens: null,
          createdAt: reserveNow,
        });

        return {
          ok: true,
          reservation: {
            logId,
            usedAfterInsert: usedToday + 1,
            dailyQuota: reserveDailyQuota,
          },
        };
      });

      if (!reserveResult.ok) {
        return reserveResult.result;
      }
      reservation = reserveResult.reservation;
    }

    let aiResponse: AiGenerateGradeOutput;
    try {
      aiResponse = await provider.generateGrade(messages);
    } catch (error) {
      if (reservation) {
        await refundReservedUsage(db, reservation.logId);
      }
      if (isAiProviderError(error)) {
        return fail(error.status, error.code);
      }
      return fail(502, 'AI_PROVIDER_ERROR');
    }

    const parsedOutput = parseAiGradeOutput(
      aiResponse.rawText,
      rubricDef,
      essayText,
    );
    if (!parsedOutput.ok) {
      // Keep the student's reservation row on malformed LLM output to prevent free-call amplification.
      if (reservation) {
        try {
          await updateReservedUsage(db, reservation.logId, aiResponse);
        } catch (updateError) {
          console.error(
            '[ai-grading] Failed to finalize reserved AI usage log after invalid output:',
            updateError,
          );
        }
      }
      return fail(502, 'AI_INVALID_OUTPUT', {
        issues: parsedOutput.issues,
      });
    }

    // Commit usage log finalization, grade upsert, and submission status atomically inside transaction.
    return await db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT 1 FROM submissions WHERE id = ${submissionId} FOR UPDATE`,
      );
      if (reservation) {
        await updateReservedUsage(tx, reservation.logId, aiResponse);
      }

      const txRows = (await tx
        .select({
          submissionId: submissions.id,
          submissionStatus: submissions.status,
          submissionClassId: submissions.classId,
          assignmentClassId: assignments.classId,
          rubricId: assignments.rubricId,
          promptConfig: assignments.promptConfig,
        })
        .from(submissions)
        .innerJoin(assignments, eq(submissions.assignmentId, assignments.id))
        .where(eq(submissions.id, submissionId))
        .limit(1)) as Array<{
        submissionId: string;
        submissionStatus: SubmissionStatus;
        submissionClassId: string | null;
        assignmentClassId: string | null;
        rubricId: string;
        promptConfig: AssignmentPromptConfig | null;
      }>;

      const txTarget = txRows[0];
      if (!txTarget) {
        return fail(404, 'SUBMISSION_NOT_FOUND');
      }
      if (txTarget.submissionStatus === 'draft') {
        return fail(400, 'SUBMISSION_DRAFT');
      }
      if (txTarget.rubricId && txTarget.rubricId !== expectedRubricId) {
        return fail(409, 'STALE_SUBMISSION_STATE');
      }

      const txEffectiveClassId =
        txTarget.submissionClassId ?? txTarget.assignmentClassId ?? null;

      const txTeacherGrades = await tx
        .select({ id: grades.id, isReleased: grades.isReleased })
        .from(grades)
        .where(
          and(
            eq(grades.submissionId, txTarget.submissionId),
            eq(grades.graderType, 'teacher'),
          ),
        );

      if (
        actor.role === 'student' &&
        (txTeacherGrades.length > 0 ||
          txTarget.submissionStatus === 'teacher_reviewed')
      ) {
        return fail(409, 'ALREADY_GRADED_BY_TEACHER');
      }

      const txNow = getNow();

      if (!reservation) {
        await tx.insert(aiUsageLogs).values({
          id: randomUUID(),
          userId: actor.id,
          classId: txEffectiveClassId,
          submissionId: txTarget.submissionId,
          provider: aiResponse.provider,
          model: aiResponse.model,
          tokensUsed: resolveLoggedTokensUsed(aiResponse),
          promptTokens: aiResponse.promptTokens,
          completionTokens: aiResponse.completionTokens,
          createdAt: txNow,
        });
      }

      const promptCfg = sanitizePromptConfig(txTarget.promptConfig);
      const hasTeacherGrade = txTeacherGrades.length > 0;
      const hasReleasedTeacherGrade = txTeacherGrades.some((g) => g.isReleased);

      const shouldInstantRelease =
        promptCfg.aiInstantRelease === true &&
        !hasTeacherGrade &&
        !hasReleasedTeacherGrade &&
        txTarget.submissionStatus !== 'teacher_reviewed';

      const releaseAiGrade =
        shouldInstantRelease ||
        (txTarget.submissionStatus === 'released' && !hasTeacherGrade);

      const nextSubmissionStatus: SubmissionStatus =
        txTarget.submissionStatus === 'teacher_reviewed' ||
        txTarget.submissionStatus === 'released'
          ? txTarget.submissionStatus
          : releaseAiGrade
            ? 'released'
            : 'ai_graded';

      const upsertedRows = (await tx
        .insert(grades)
        .values({
          id: randomUUID(),
          submissionId: txTarget.submissionId,
          graderType: 'ai',
          graderId: null,
          totalScore: parsedOutput.data.totalScore,
          maxScore: parsedOutput.data.maxScore,
          criteriaScores: parsedOutput.data.criteriaScores,
          inlineAnnotations: parsedOutput.data.inlineAnnotations,
          modelRewrite: parsedOutput.data.modelRewrite,
          overallFeedback: parsedOutput.data.overallFeedback,
          isReleased: releaseAiGrade,
          releasedAt: releaseAiGrade ? txNow : null,
          updatedAt: txNow,
        })
        .onConflictDoUpdate({
          target: [grades.submissionId, grades.graderType],
          set: {
            graderId: null,
            totalScore: parsedOutput.data.totalScore,
            maxScore: parsedOutput.data.maxScore,
            criteriaScores: parsedOutput.data.criteriaScores,
            inlineAnnotations: parsedOutput.data.inlineAnnotations,
            modelRewrite: parsedOutput.data.modelRewrite,
            overallFeedback: parsedOutput.data.overallFeedback,
            isReleased: releaseAiGrade,
            releasedAt: releaseAiGrade ? txNow : null,
            updatedAt: txNow,
          },
        })
        .returning({
          id: grades.id,
          submissionId: grades.submissionId,
          graderType: grades.graderType,
          totalScore: grades.totalScore,
          maxScore: grades.maxScore,
          criteriaScores: grades.criteriaScores,
          inlineAnnotations: grades.inlineAnnotations,
          modelRewrite: grades.modelRewrite,
          overallFeedback: grades.overallFeedback,
          isReleased: grades.isReleased,
          releasedAt: grades.releasedAt,
          updatedAt: grades.updatedAt,
        })) as RawGradeRow[];

      await tx
        .update(submissions)
        .set({
          status: nextSubmissionStatus,
          updatedAt: txNow,
        })
        .where(eq(submissions.id, txTarget.submissionId));

      const savedRow = upsertedRows[0];
      const quotaSummary = reservation
        ? {
            unlimited: false,
            used: reservation.usedAfterInsert,
            quota: reservation.dailyQuota,
            remaining: Math.max(
              0,
              reservation.dailyQuota - reservation.usedAfterInsert,
            ),
          }
        : {
            unlimited: true,
            used: 0,
            quota: null,
            remaining: null,
          };

      return {
        ok: true,
        data: {
          submissionId: txTarget.submissionId,
          submissionStatus: nextSubmissionStatus,
          grade: mapGradeRow(savedRow, parsedOutput.data.maxScore),
          provider: aiResponse.provider,
          model: aiResponse.model,
          quota: quotaSummary,
        },
      };
    });
  } catch (error) {
    console.error('[ai-grading] Failed to grade submission with AI:', error);
    return fail(503, 'DATABASE_UNAVAILABLE');
  }
}
