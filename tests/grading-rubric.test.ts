import { describe, expect, it } from 'vitest';
import { courses, rubrics } from '@/db/schema';
import { seedDatabase, seedRubrics } from '@/db/seed';
import {
  calculateTotalScore,
  gradePayloadSchema,
  MAX_RUBRIC_SCORE,
  roundScore,
  rubricCriterionSchema,
  rubricErrorCodeSchema,
  submissionTelemetrySchema,
  validateCriteriaScores,
  validateGradePayload,
  validateInlineAnnotations,
} from '@/lib/grading/rubric';
import {
  CANONICAL_RUBRICS,
  getCanonicalRubricByCode,
  isValidRubricCode,
  RUBRIC_CODES,
  STANDARD_ERROR_CODES,
} from '@/lib/grading/rubrics-catalog';

describe('Canonical rubrics catalog', () => {
  it('defines the 5 canonical rubrics with valid criteria sums, error codes, and AI prompts', () => {
    const codes = CANONICAL_RUBRICS.map((rubric) => rubric.code);
    expect(codes).toEqual([
      'sentence',
      'paragraph',
      'paragraph_analytic_5',
      'vstep_task1',
      'essay',
    ]);
    expect(codes).toEqual([...RUBRIC_CODES]);
    expect(new Set(CANONICAL_RUBRICS.map((r) => r.id)).size).toBe(5);

    expect(isValidRubricCode('sentence')).toBe(true);
    expect(isValidRubricCode('paragraph_analytic_5')).toBe(true);
    expect(isValidRubricCode('vstep_task1')).toBe(true);
    expect(isValidRubricCode('unknown')).toBe(false);
    expect(getCanonicalRubricByCode('paragraph')?.id).toBe('rubric-paragraph');
    expect(getCanonicalRubricByCode('paragraph_analytic_5')?.id).toBe(
      'rubric-paragraph-analytic-5',
    );
    expect(getCanonicalRubricByCode('paragraph_analytic_5')?.maxScore).toBe(25);
    expect(
      getCanonicalRubricByCode('paragraph_analytic_5')?.criteria,
    ).toHaveLength(5);

    const requiredErrorCodes = [
      'GR',
      'VOC',
      'COH',
      'SP',
      'TR',
      'PUNC',
      'REG',
      'ORG',
    ];
    const catalogErrorCodes = STANDARD_ERROR_CODES.map((ec) => ec.code);
    for (const required of requiredErrorCodes) {
      expect(catalogErrorCodes).toContain(required);
    }

    for (const rubric of CANONICAL_RUBRICS) {
      expect(rubric.maxScore).toBe(
        rubric.code === 'paragraph_analytic_5' ? 25 : 10,
      );
      expect(rubric.aiSystemPrompt.trim().length).toBeGreaterThan(20);

      const criterionKeys = new Set<string>();
      let maxSum = 0;
      for (const criterion of rubric.criteria) {
        expect(rubricCriterionSchema.safeParse(criterion).success).toBe(true);
        expect(criterionKeys.has(criterion.key)).toBe(false);
        criterionKeys.add(criterion.key);
        expect(rubric.aiSystemPrompt).toContain(`"${criterion.key}"`);
        maxSum = roundScore(maxSum + criterion.max);
      }
      expect(maxSum).toBe(rubric.maxScore);

      const errorCodes = new Set<string>();
      for (const ec of rubric.errorCodes) {
        expect(rubricErrorCodeSchema.safeParse(ec).success).toBe(true);
        expect(errorCodes.has(ec.code)).toBe(false);
        errorCodes.add(ec.code);
      }
      for (const required of requiredErrorCodes) {
        expect(errorCodes.has(required)).toBe(true);
      }
    }

    expect(
      rubricErrorCodeSchema.safeParse({
        ...STANDARD_ERROR_CODES[0],
        color: 'neon-pink',
      }).success,
    ).toBe(false);
  });
});

describe('Rubric scoring and criteria_scores validation', () => {
  const paragraphRubric = getCanonicalRubricByCode('paragraph')!;

  it('rounds and sums decimal scores cleanly without IEEE 754 drift', () => {
    expect(roundScore(0.1 + 0.2)).toBe(0.3);
    expect(roundScore(1.005)).toBe(1.01);
    expect(roundScore(-1.005)).toBe(-1.01);
    expect(roundScore(-0)).toBe(0);
    expect(
      calculateTotalScore([
        { score: 2.25 },
        { score: 2.0 },
        { score: 2.25 },
        { score: 1.75 },
      ]),
    ).toBe(8.25);
    expect(
      calculateTotalScore([{ score: 1.1 }, { score: 2.2 }, { score: 0.3 }]),
    ).toBe(3.6);
    expect(() => roundScore(Number.NaN)).toThrow(RangeError);
    expect(() => roundScore(1.5, -1)).toThrow(RangeError);
    expect(() => roundScore(1.5, 1.5)).toThrow(RangeError);
    expect(() => roundScore(1.5, Number.NaN)).toThrow(RangeError);
    expect(() => roundScore(1.5, 11)).toThrow(RangeError);
    expect(() => roundScore(1e307, 2)).toThrow(RangeError);
    expect(() =>
      calculateTotalScore([{ score: Number.POSITIVE_INFINITY }]),
    ).toThrow(RangeError);
  });

  it('validates complete criteria_scores, orders canonically, and computes exact totalScore', () => {
    const result = validateCriteriaScores(paragraphRubric, [
      {
        key: 'grammar_accuracy',
        label: 'Grammatical Range & Accuracy',
        score: 1.75,
        max: 2.5,
        comment: 'Minor agreement errors.',
      },
      {
        key: 'task_response',
        label: 'Task Response & Idea Development',
        score: 2.25,
        max: 2.5,
        comment: '  Clear main ideas and examples.  ',
      },
      {
        key: 'lexical_resource',
        label: 'Lexical Resource',
        score: 2.25,
        max: 2.5,
      },
      {
        key: 'coherence_cohesion',
        label: 'Organization, Unity & Cohesion',
        score: 2.0,
        max: 2.5,
        comment: 'Good transitions.',
      },
    ]);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error('Expected valid criteria scores');
    }
    expect(result.totalScore).toBe(8.25);
    expect(result.maxScore).toBe(10);
    expect(result.criteriaScores.map((item) => item.key)).toEqual(
      paragraphRubric.criteria.map((item) => item.key),
    );
    expect(result.criteriaScores[0].comment).toBe(
      'Clear main ideas and examples.',
    );
    expect(result.criteriaScores[2].comment).toBe('');
  });

  it('rejects schema-invalid criteria inputs, invalid rubric definitions, and prevents cascading TOTAL_EXCEEDS_MAX', () => {
    const nonArray = validateCriteriaScores(paragraphRubric, 'not-an-array');
    expect(nonArray.ok).toBe(false);
    if (!nonArray.ok) {
      expect(nonArray.errors[0]).toMatchObject({
        code: 'SCHEMA_INVALID',
        path: 'criteriaScores',
      });
    }

    const badSchemaItems = validateCriteriaScores(paragraphRubric, [
      { key: '', label: ' ', score: Number.NaN, max: MAX_RUBRIC_SCORE + 1 },
    ]);
    expect(badSchemaItems.ok).toBe(false);
    if (!badSchemaItems.ok) {
      expect(
        badSchemaItems.errors.every((e) => e.code === 'SCHEMA_INVALID'),
      ).toBe(true);
      const paths = badSchemaItems.errors.map((e) => e.path);
      expect(paths).toContain('criteriaScores.0.key');
      expect(paths).toContain('criteriaScores.0.label');
      expect(paths).toContain('criteriaScores.0.score');
      expect(paths).toContain('criteriaScores.0.max');
    }

    const badRubric = validateCriteriaScores(
      {
        maxScore: 1000,
        criteria: [
          {
            key: 'dup',
            label: 'A',
            labelVi: 'A',
            max: 5,
            description: 'd',
            descriptionVi: 'd',
          },
          {
            key: 'dup',
            label: 'B',
            labelVi: 'B',
            max: 5,
            description: 'd',
            descriptionVi: 'd',
          },
        ],
      },
      [],
    );
    expect(badRubric.ok).toBe(false);
    if (!badRubric.ok) {
      expect(badRubric.errors.map((e) => e.code)).toContain('INVALID_RUBRIC');
      expect(badRubric.errors.map((e) => e.path)).toContain('rubric.maxScore');
      expect(badRubric.errors.map((e) => e.path)).toContain(
        'rubric.criteria.1.key',
      );
    }

    const emptyCriteriaRubric = validateCriteriaScores(
      { maxScore: 10, criteria: [] },
      [],
    );
    expect(emptyCriteriaRubric.ok).toBe(false);
    if (!emptyCriteriaRubric.ok) {
      expect(emptyCriteriaRubric.errors[0].code).toBe('INVALID_RUBRIC');
    }

    const singleOverflow = validateCriteriaScores(paragraphRubric, [
      { key: 'task_response', label: 'TR', score: 12, max: 2.5 },
      { key: 'coherence_cohesion', label: 'CC', score: 2.0, max: 2.5 },
      { key: 'lexical_resource', label: 'LR', score: 2.0, max: 2.5 },
      { key: 'grammar_accuracy', label: 'GA', score: 2.0, max: 2.5 },
    ]);
    expect(singleOverflow.ok).toBe(false);
    if (!singleOverflow.ok) {
      const codes = singleOverflow.errors.map((e) => e.code);
      expect(codes).toEqual(['SCORE_OUT_OF_RANGE']);
    }
  });

  it('rejects missing, unknown, duplicate, out-of-range, and mismatched-max criteria', () => {
    const missingResult = validateCriteriaScores(paragraphRubric, [
      {
        key: 'task_response',
        label: 'Task Response',
        score: 2.0,
        max: 2.5,
      },
    ]);
    expect(missingResult.ok).toBe(false);
    if (!missingResult.ok) {
      expect(
        missingResult.errors.filter((e) => e.code === 'MISSING_CRITERION'),
      ).toHaveLength(3);
    }

    const badItemsResult = validateCriteriaScores(paragraphRubric, [
      {
        key: 'task_response',
        label: 'Task Response',
        score: 2.6,
        max: 2.5,
      },
      {
        key: 'task_response',
        label: 'Task Response Duplicate',
        score: 1.0,
        max: 2.5,
      },
      {
        key: 'coherence_cohesion',
        label: 'Coherence',
        score: -0.5,
        max: 3.0,
      },
      {
        key: 'lexical_resource',
        label: 'Lexical',
        score: 2.0,
        max: 2.5,
      },
      {
        key: 'unknown_key',
        label: 'Unknown',
        score: 1.0,
        max: 2.5,
      },
    ]);
    expect(badItemsResult.ok).toBe(false);
    if (!badItemsResult.ok) {
      const codes = badItemsResult.errors.map((e) => e.code);
      expect(codes).toContain('SCORE_OUT_OF_RANGE');
      expect(codes).toContain('DUPLICATE_CRITERION');
      expect(codes).toContain('MAX_MISMATCH');
      expect(codes).toContain('UNKNOWN_CRITERION');
      expect(codes).toContain('MISSING_CRITERION');
    }

    const cappedRubric = {
      maxScore: 5,
      criteria: [
        {
          key: 'c1',
          label: 'C1',
          labelVi: 'C1',
          max: 3,
          description: 'desc',
          descriptionVi: 'mô tả',
        },
        {
          key: 'c2',
          label: 'C2',
          labelVi: 'C2',
          max: 3,
          description: 'desc',
          descriptionVi: 'mô tả',
        },
      ],
    };
    const exceedsTotal = validateCriteriaScores(cappedRubric, [
      { key: 'c1', label: 'C1', score: 3, max: 3 },
      { key: 'c2', label: 'C2', score: 2.5, max: 3 },
    ]);
    expect(exceedsTotal.ok).toBe(false);
    if (!exceedsTotal.ok) {
      expect(exceedsTotal.errors.map((e) => e.code)).toContain(
        'TOTAL_EXCEEDS_MAX',
      );
    }

    const tinyOutOfBounds = validateCriteriaScores(paragraphRubric, [
      { key: 'task_response', label: 'TR', score: 2.504, max: 2.5 },
      { key: 'coherence_cohesion', label: 'CC', score: -0.001, max: 2.5 },
      { key: 'lexical_resource', label: 'LR', score: 2.0, max: 2.501 },
      { key: 'grammar_accuracy', label: 'GA', score: 2.0, max: 2.5 },
    ]);
    expect(tinyOutOfBounds.ok).toBe(false);
    if (!tinyOutOfBounds.ok) {
      const codes = tinyOutOfBounds.errors.map((e) => e.code);
      expect(codes.filter((c) => c === 'SCORE_OUT_OF_RANGE')).toHaveLength(2);
      expect(codes).toContain('MAX_MISMATCH');
    }
  });
});

describe('Inline annotations and unified grade payload validation', () => {
  const essayRubric = getCanonicalRubricByCode('essay')!;
  const sampleText =
    'Regular exercise have many benefit for students because it improves focus.';

  it('accepts valid inline annotations matching exact text offsets and rubric error codes', () => {
    const start = sampleText.indexOf('have many benefit');
    const end = start + 'have many benefit'.length;

    const result = validateInlineAnnotations(
      [
        {
          id: 'ann-1',
          start,
          end,
          quote: 'have many benefit',
          errorCode: 'GR',
          comment: 'Subject-verb agreement and plural noun needed.',
          suggestion: 'has many benefits',
        },
      ],
      { text: sampleText, rubric: essayRubric },
    );

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error('Expected valid inline annotations');
    }
    expect(result.inlineAnnotations).toHaveLength(1);
    expect(result.inlineAnnotations[0].quote).toBe('have many benefit');
  });

  it('rejects each invalid offset rule individually, quote length mismatches, Unicode surrogate splits, and semantic errors', () => {
    const zeroLength = validateInlineAnnotations([
      {
        id: 'ann-bad-range',
        start: 10,
        end: 10,
        quote: 'x',
        errorCode: 'GR',
        comment: 'Zero-length span',
        suggestion: 'y',
      },
    ]);
    expect(zeroLength.ok).toBe(false);
    if (!zeroLength.ok) {
      expect(zeroLength.errors[0]).toMatchObject({
        code: 'SCHEMA_INVALID',
        path: 'inlineAnnotations.0.end',
        message: 'INVALID_OFFSET_RANGE',
      });
    }

    const negativeStart = validateInlineAnnotations([
      {
        id: 'ann-negative',
        start: -1,
        end: 4,
        quote: 'Regu',
        errorCode: 'GR',
        comment: 'Negative start',
        suggestion: 'Regular',
      },
    ]);
    expect(negativeStart.ok).toBe(false);
    if (!negativeStart.ok) {
      expect(negativeStart.errors[0]).toMatchObject({
        code: 'SCHEMA_INVALID',
        path: 'inlineAnnotations.0.start',
        message: 'START_OFFSET_NEGATIVE',
      });
    }

    const zeroEnd = validateInlineAnnotations([
      {
        id: 'ann-zero-end',
        start: 0,
        end: 0,
        quote: 'x',
        errorCode: 'GR',
        comment: 'Zero end',
      },
    ]);
    expect(zeroEnd.ok).toBe(false);
    if (!zeroEnd.ok) {
      expect(zeroEnd.errors.map((e) => e.message)).toContain(
        'END_OFFSET_POSITIVE',
      );
    }

    const floatOffsets = validateInlineAnnotations([
      {
        id: 'ann-float',
        start: 1.5,
        end: 5.5,
        quote: 'egul',
        errorCode: 'GR',
        comment: 'Non-integer offset',
        suggestion: 'Regular',
      },
    ]);
    expect(floatOffsets.ok).toBe(false);
    if (!floatOffsets.ok) {
      expect(floatOffsets.errors.map((e) => e.path)).toEqual([
        'inlineAnnotations.0.start',
        'inlineAnnotations.0.end',
      ]);
      expect(
        floatOffsets.errors.every(
          (e) => e.message === 'OFFSET_MUST_BE_INTEGER',
        ),
      ).toBe(true);
    }

    const noTextLengthMismatch = validateInlineAnnotations([
      {
        id: 'ann-len',
        start: 0,
        end: 100,
        quote: 'a',
        errorCode: 'GR',
        comment: 'Span length does not match quote length',
      },
    ]);
    expect(noTextLengthMismatch.ok).toBe(false);
    if (!noTextLengthMismatch.ok) {
      expect(noTextLengthMismatch.errors[0].code).toBe('QUOTE_LENGTH_MISMATCH');
    }

    const emojiText = 'Good 🎯 work';
    const emojiStart = emojiText.indexOf('🎯');
    const emojiOk = validateInlineAnnotations(
      [
        {
          id: 'ann-emoji-ok',
          start: emojiStart,
          end: emojiStart + 2,
          quote: '🎯',
          errorCode: 'REG',
          comment: 'Avoid emoji in academic essays.',
        },
      ],
      { text: emojiText, rubric: essayRubric },
    );
    expect(emojiOk.ok).toBe(true);
    if (emojiOk.ok) {
      expect(emojiOk.inlineAnnotations[0].suggestion).toBe('');
    }

    const splitSurrogate = validateInlineAnnotations(
      [
        {
          id: 'ann-emoji-split',
          start: emojiStart,
          end: emojiStart + 1,
          quote: emojiText.slice(emojiStart, emojiStart + 1),
          errorCode: 'REG',
          comment: 'Splits UTF-16 surrogate pair.',
        },
      ],
      { text: emojiText, rubric: essayRubric },
    );
    expect(splitSurrogate.ok).toBe(false);
    if (!splitSurrogate.ok) {
      expect(splitSurrogate.errors.map((e) => e.code)).toContain(
        'INVALID_UNICODE_BOUNDARY',
      );
    }

    const semanticErrors = validateInlineAnnotations(
      [
        {
          id: 'ann-1',
          start: 0,
          end: 999,
          quote: 'Regular',
          errorCode: 'GR',
          comment: 'Exceeds text length',
          suggestion: 'Daily',
        },
        {
          id: 'ann-1',
          start: 0,
          end: 7,
          quote: 'WrongQuote',
          errorCode: 'NOT_A_CODE',
          comment: 'Quote does not match slice and error code is unknown',
          suggestion: '',
        },
      ],
      { text: sampleText, rubric: essayRubric },
    );

    expect(semanticErrors.ok).toBe(false);
    if (!semanticErrors.ok) {
      const codes = semanticErrors.errors.map((e) => e.code);
      expect(codes).toContain('OFFSET_OUT_OF_BOUNDS');
      expect(codes).toContain('DUPLICATE_ANNOTATION_ID');
      expect(codes).toContain('INVALID_ERROR_CODE');
      expect(codes).toContain('QUOTE_MISMATCH');
    }
  });

  it('validates unified grade payloads in both camelCase and AI snake_case contract, plus omitted defaults and rejection paths', () => {
    const start = sampleText.indexOf('have many benefit');
    const end = start + 'have many benefit'.length;
    const validCriteria = [
      { key: 'task_response', label: 'Task Response', score: 2.0, max: 2.5 },
      {
        key: 'coherence_cohesion',
        label: 'Coherence & Cohesion',
        score: 2.0,
        max: 2.5,
      },
      {
        key: 'lexical_resource',
        label: 'Lexical Resource',
        score: 1.75,
        max: 2.5,
      },
      {
        key: 'grammar_accuracy',
        label: 'Grammatical Range & Accuracy',
        score: 1.75,
        max: 2.5,
      },
    ];

    const valid = validateGradePayload(
      essayRubric,
      {
        criteriaScores: validCriteria,
        inlineAnnotations: [
          {
            id: 'ann-1',
            start,
            end,
            quote: 'have many benefit',
            errorCode: 'GR',
            comment: 'Use singular verb and plural noun.',
            suggestion: 'has many benefits',
          },
        ],
        modelRewrite:
          '  Regular exercise has many benefits for students because it improves focus.  ',
        overallFeedback: '  Solid draft; review subject-verb agreement.  ',
      },
      { text: sampleText },
    );

    expect(valid.ok).toBe(true);
    if (!valid.ok) {
      throw new Error('Expected valid grade payload');
    }
    expect(valid.data.totalScore).toBe(7.5);
    expect(valid.data.maxScore).toBe(10);
    expect(valid.data.modelRewrite).toBe(
      'Regular exercise has many benefits for students because it improves focus.',
    );
    expect(valid.data.overallFeedback).toBe(
      'Solid draft; review subject-verb agreement.',
    );

    const validSnakeCaseAi = validateGradePayload(
      essayRubric,
      {
        criteria_scores: validCriteria,
        inline_annotations: [
          {
            id: 'ann-ai-1',
            start,
            end,
            quote: 'have many benefit',
            errorCode: 'GR',
            comment: 'Subject-verb agreement.',
            suggestion: 'has many benefits',
          },
        ],
        model_rewrite: 'Regular exercise has many benefits.',
        overall_feedback: 'Clear structure.',
      },
      { text: sampleText },
    );
    expect(validSnakeCaseAi.ok).toBe(true);
    if (validSnakeCaseAi.ok) {
      expect(validSnakeCaseAi.data.totalScore).toBe(7.5);
      expect(validSnakeCaseAi.data.inlineAnnotations).toHaveLength(1);
    }

    const omittedDefaults = validateGradePayload(essayRubric, {
      criteriaScores: validCriteria,
    });
    expect(omittedDefaults.ok).toBe(true);
    if (omittedDefaults.ok) {
      expect(omittedDefaults.data.inlineAnnotations).toEqual([]);
      expect(omittedDefaults.data.modelRewrite).toBe('');
      expect(omittedDefaults.data.overallFeedback).toBe('');
    }

    for (const invalidRoot of [null, 'text', 42, []]) {
      const rootRes = validateGradePayload(essayRubric, invalidRoot);
      expect(rootRes.ok).toBe(false);
      if (!rootRes.ok) {
        expect(rootRes.errors[0]).toMatchObject({
          code: 'SCHEMA_INVALID',
          path: 'grade',
        });
      }
    }

    const nullFieldsRes = validateGradePayload(essayRubric, {
      criteriaScores: validCriteria,
      inlineAnnotations: null,
      modelRewrite: null,
      overallFeedback: 123,
    });
    expect(nullFieldsRes.ok).toBe(false);
    if (!nullFieldsRes.ok) {
      const paths = nullFieldsRes.errors.map((e) => e.path);
      expect(paths).toContain('inlineAnnotations');
      expect(paths).toContain('modelRewrite');
      expect(paths).toContain('overallFeedback');
    }

    const forwardedErrorsRes = validateGradePayload(
      essayRubric,
      {
        criteriaScores: [validCriteria[0]],
        inlineAnnotations: [
          {
            id: 'ann-bad',
            start,
            end,
            quote: 'wrong text slice!',
            errorCode: 'BAD_CODE',
            comment: 'Mismatch',
            suggestion: '',
          },
        ],
      },
      { text: sampleText },
    );
    expect(forwardedErrorsRes.ok).toBe(false);
    if (!forwardedErrorsRes.ok) {
      const codes = forwardedErrorsRes.errors.map((e) => e.code);
      expect(codes).toContain('MISSING_CRITERION');
      expect(codes).toContain('INVALID_ERROR_CODE');
      expect(codes).toContain('QUOTE_MISMATCH');
    }

    const mixedCaseDup = validateGradePayload(essayRubric, {
      criteriaScores: validCriteria,
      criteria_scores: validCriteria,
    });
    expect(mixedCaseDup.ok).toBe(false);

    expect(
      gradePayloadSchema.safeParse({
        criteriaScores: validCriteria,
        modelRewrite: '  trimmed  ',
      }).success,
    ).toBe(true);

    expect(
      submissionTelemetrySchema.safeParse({
        tabSwitches: 2,
        pasteEvents: [
          { at: '2026-11-29T08:10:00Z', chars: 140, blocked: false },
          { at: '2026-11-29T15:10:00+07:00', chars: 20, blocked: true },
        ],
      }).success,
    ).toBe(true);
    expect(
      submissionTelemetrySchema.safeParse({
        tabSwitches: 0,
        pasteEvents: [{ at: '   ', chars: 10, blocked: false }],
      }).success,
    ).toBe(false);
  });
});

describe('seedRubrics idempotency', () => {
  it('runs inside a transaction, conflicts on rubrics.code, and updates stale rows while preserving id and createdAt', async () => {
    const staleCreatedAt = new Date('2025-02-01T00:00:00.000Z');
    const store = new Map<string, Record<string, unknown>>([
      [
        'paragraph',
        {
          id: 'legacy-paragraph-rubric-id',
          code: 'paragraph',
          title: 'Stale Paragraph Rubric',
          maxScore: 5,
          criteria: [],
          errorCodes: [],
          aiSystemPrompt: 'stale',
          createdAt: staleCreatedAt,
          updatedAt: staleCreatedAt,
        },
      ],
    ]);

    const insertedTables: unknown[] = [];
    const conflictTargets: unknown[] = [];
    let transactionCalls = 0;

    const tx = {
      insert: (table: unknown) => {
        insertedTables.push(table);
        return {
          values: (row: Record<string, unknown>) => ({
            onConflictDoUpdate: async ({
              target,
              set,
            }: {
              target: unknown;
              set: Record<string, unknown>;
            }) => {
              conflictTargets.push(target);
              const code = String(row.code);
              const existing = store.get(code);
              store.set(code, existing ? { ...existing, ...set } : { ...row });
            },
          }),
        };
      },
    };

    const mockDb = {
      transaction: async (callback: (txArg: typeof tx) => Promise<void>) => {
        transactionCalls += 1;
        await callback(tx);
      },
    };

    const firstCount = await seedRubrics(
      mockDb as unknown as Parameters<typeof seedRubrics>[0],
    );
    const secondCount = await seedRubrics(
      mockDb as unknown as Parameters<typeof seedRubrics>[0],
    );

    expect(firstCount).toBe(5);
    expect(secondCount).toBe(5);
    expect(transactionCalls).toBe(2);
    expect(insertedTables).toHaveLength(10);
    expect(insertedTables.every((table) => table === rubrics)).toBe(true);
    expect(conflictTargets).toHaveLength(10);
    expect(conflictTargets.every((target) => target === rubrics.code)).toBe(
      true,
    );
    expect(store.size).toBe(5);

    const updatedParagraph = store.get('paragraph');
    expect(updatedParagraph?.id).toBe('legacy-paragraph-rubric-id');
    expect(updatedParagraph?.createdAt).toBe(staleCreatedAt);
    expect(updatedParagraph?.title).toBe('Academic Paragraph Rubric');
    expect(updatedParagraph?.maxScore).toBe(10);
    expect((updatedParagraph?.criteria as unknown[]).length).toBe(4);
    expect((updatedParagraph?.errorCodes as unknown[]).length).toBe(8);
    expect(updatedParagraph?.updatedAt).not.toBe(staleCreatedAt);
  });

  it('seedDatabase orchestrates both canonical courses and rubrics seeding', async () => {
    const tablesSeeded: unknown[] = [];
    const tx = {
      insert: (table: unknown) => {
        tablesSeeded.push(table);
        return {
          values: () => ({
            onConflictDoUpdate: async () => {},
          }),
        };
      },
    };
    const mockDb = {
      transaction: async (callback: (txArg: typeof tx) => Promise<void>) => {
        await callback(tx);
      },
    };

    const result = await seedDatabase(
      mockDb as unknown as Parameters<typeof seedDatabase>[0],
    );
    expect(result).toEqual({ coursesCount: 6, rubricsCount: 5 });
    expect(tablesSeeded.filter((t) => t === courses)).toHaveLength(6);
    expect(tablesSeeded.filter((t) => t === rubrics)).toHaveLength(5);
  });
});
