import { describe, expect, it } from 'vitest';
import { rubrics } from '@/db/schema';
import { seedRubrics } from '@/db/seed';
import {
  calculateTotalScore,
  roundScore,
  rubricCriterionSchema,
  rubricErrorCodeSchema,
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
  it('defines the 4 canonical rubrics with valid criteria sums, error codes, and AI prompts', () => {
    const codes = CANONICAL_RUBRICS.map((rubric) => rubric.code);
    expect(codes).toEqual(['sentence', 'paragraph', 'vstep_task1', 'essay']);
    expect(codes).toEqual([...RUBRIC_CODES]);
    expect(new Set(CANONICAL_RUBRICS.map((r) => r.id)).size).toBe(4);

    expect(isValidRubricCode('sentence')).toBe(true);
    expect(isValidRubricCode('vstep_task1')).toBe(true);
    expect(isValidRubricCode('unknown')).toBe(false);
    expect(getCanonicalRubricByCode('paragraph')?.id).toBe('rubric-paragraph');

    const requiredErrorCodes = ['GR', 'VOC', 'COH', 'SP', 'TR', 'PUNC', 'REG'];
    const catalogErrorCodes = STANDARD_ERROR_CODES.map((ec) => ec.code);
    for (const required of requiredErrorCodes) {
      expect(catalogErrorCodes).toContain(required);
    }

    for (const rubric of CANONICAL_RUBRICS) {
      expect(rubric.maxScore).toBe(10);
      expect(rubric.aiSystemPrompt.trim().length).toBeGreaterThan(20);

      const criterionKeys = new Set<string>();
      let maxSum = 0;
      for (const criterion of rubric.criteria) {
        expect(rubricCriterionSchema.safeParse(criterion).success).toBe(true);
        expect(criterionKeys.has(criterion.key)).toBe(false);
        criterionKeys.add(criterion.key);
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
  });
});

describe('Rubric scoring and criteria_scores validation', () => {
  const paragraphRubric = getCanonicalRubricByCode('paragraph')!;

  it('rounds and sums decimal scores cleanly without IEEE 754 drift', () => {
    expect(roundScore(0.1 + 0.2)).toBe(0.3);
    expect(roundScore(1.005)).toBe(1.01);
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
    expect(() => calculateTotalScore([{ score: Number.POSITIVE_INFINITY }])).toThrow(
      RangeError,
    );
  });

  it('validates complete criteria_scores and computes exact totalScore', () => {
    const result = validateCriteriaScores(paragraphRubric, [
      {
        key: 'task_response',
        label: 'Task Response & Idea Development',
        score: 2.25,
        max: 2.5,
        comment: '  Clear main ideas and examples.  ',
      },
      {
        key: 'coherence_cohesion',
        label: 'Organization, Unity & Cohesion',
        score: 2.0,
        max: 2.5,
        comment: 'Good transitions.',
      },
      {
        key: 'lexical_resource',
        label: 'Lexical Resource',
        score: 2.25,
        max: 2.5,
      },
      {
        key: 'grammar_accuracy',
        label: 'Grammatical Range & Accuracy',
        score: 1.75,
        max: 2.5,
        comment: 'Minor agreement errors.',
      },
    ]);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error('Expected valid criteria scores');
    }
    expect(result.totalScore).toBe(8.25);
    expect(result.maxScore).toBe(10);
    expect(result.criteriaScores[0].comment).toBe(
      'Clear main ideas and examples.',
    );
    expect(result.criteriaScores[2].comment).toBe('');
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

  it('rejects invalid offset ranges, out-of-bounds spans, quote mismatches, duplicate ids, and unknown error codes', () => {
    const schemaErrors = validateInlineAnnotations([
      {
        id: 'ann-bad-range',
        start: 10,
        end: 10,
        quote: 'x',
        errorCode: 'GR',
        comment: 'Zero-length span',
        suggestion: 'y',
      },
      {
        id: 'ann-negative',
        start: -1,
        end: 4,
        quote: 'Regu',
        errorCode: 'GR',
        comment: 'Negative start',
        suggestion: 'Regular',
      },
      {
        id: 'ann-float',
        start: 1.5,
        end: 5,
        quote: 'egul',
        errorCode: 'GR',
        comment: 'Non-integer offset',
        suggestion: 'Regular',
      },
    ]);
    expect(schemaErrors.ok).toBe(false);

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

  it('validates a complete unified grade payload for manual or AI grading', () => {
    const start = sampleText.indexOf('have many benefit');
    const end = start + 'have many benefit'.length;

    const valid = validateGradePayload(
      essayRubric,
      {
        criteriaScores: [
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
        ],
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

    expect(firstCount).toBe(4);
    expect(secondCount).toBe(4);
    expect(transactionCalls).toBe(2);
    expect(insertedTables).toHaveLength(8);
    expect(insertedTables.every((table) => table === rubrics)).toBe(true);
    expect(conflictTargets).toHaveLength(8);
    expect(conflictTargets.every((target) => target === rubrics.code)).toBe(
      true,
    );
    expect(store.size).toBe(4);

    const updatedParagraph = store.get('paragraph');
    expect(updatedParagraph?.id).toBe('legacy-paragraph-rubric-id');
    expect(updatedParagraph?.createdAt).toBe(staleCreatedAt);
    expect(updatedParagraph?.title).toBe('Academic Paragraph Rubric');
    expect(updatedParagraph?.maxScore).toBe(10);
    expect((updatedParagraph?.criteria as unknown[]).length).toBe(4);
    expect((updatedParagraph?.errorCodes as unknown[]).length).toBe(8);
    expect(updatedParagraph?.updatedAt).not.toBe(staleCreatedAt);
  });
});
