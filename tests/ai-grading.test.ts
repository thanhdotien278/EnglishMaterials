import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  aiGradeRequestSchema,
  buildAiGradingMessages,
  evaluateDailyQuota,
  getDailyQuotaWindow,
  parseAiGradeOutput,
} from '@/lib/ai/grading';
import {
  AiProviderError,
  AnthropicProvider,
  createAiGradingProvider,
  GeminiProvider,
  MAX_AI_TIMEOUT_MS,
  OpenAIProvider,
  resolveAiTimeoutMs,
} from '@/lib/ai/provider';
import {
  assignmentPromptConfigSchema,
  mergeAssignmentPromptConfig,
  updatePromptConfigSchema,
} from '@/lib/grading/queue';
import { getCanonicalRubricByCode } from '@/lib/grading/rubrics-catalog';

const PARAGRAPH_RUBRIC = getCanonicalRubricByCode('paragraph')!;
const SAMPLE_ESSAY =
  'Students 😀 have many benefit from lifelong learning because it sharpens critical thinking.';

function makeValidPayloadString(essayText = SAMPLE_ESSAY, camel = false): string {
  const quote = 'have many benefit';
  const start = essayText.indexOf(quote);
  const end = start + quote.length;

  const criteria = PARAGRAPH_RUBRIC.criteria.map((c, idx) => ({
    key: c.key,
    label: c.label,
    score: idx === 0 ? 2 : 1.75,
    max: c.max,
    comment: 'Clear control.',
  }));
  const annotations = [
    {
      id: 'ann-1',
      start,
      end,
      quote,
      errorCode: 'GR',
      comment: 'Plural noun required after "many".',
      suggestion: 'have many benefits',
    },
  ];

  if (camel) {
    return JSON.stringify({
      criteriaScores: criteria,
      inlineAnnotations: annotations,
      modelRewrite: 'Students gain many benefits from lifelong learning.',
      overallFeedback: 'Strong topic focus; fix plural agreement.',
    });
  }

  return JSON.stringify({
    criteria_scores: criteria,
    inline_annotations: annotations,
    model_rewrite: 'Students gain many benefits from lifelong learning.',
    overall_feedback: 'Strong topic focus; fix plural agreement.',
  });
}

describe('Story 5.3: Pure AI grading parser, quota helpers & multi-provider adapters', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('validates snake_case, camelCase, and fenced JSON AI outputs with UTF-16 offset checks', () => {
    expect(aiGradeRequestSchema.safeParse({ submissionId: ' sub-1 ' }).success).toBe(true);
    expect(aiGradeRequestSchema.safeParse({ submissionId: '   ' }).success).toBe(false);

    const snakeResult = parseAiGradeOutput(
      makeValidPayloadString(SAMPLE_ESSAY, false),
      PARAGRAPH_RUBRIC,
      SAMPLE_ESSAY,
    );
    expect(snakeResult.ok).toBe(true);
    if (snakeResult.ok) {
      expect(snakeResult.data.totalScore).toBe(7.25);
      expect(snakeResult.data.maxScore).toBe(10);
      expect(snakeResult.data.inlineAnnotations[0]?.quote).toBe('have many benefit');
    }

    const fencedCamel = `\`\`\`json\n${makeValidPayloadString(SAMPLE_ESSAY, true)}\n\`\`\``;
    const camelResult = parseAiGradeOutput(
      fencedCamel,
      PARAGRAPH_RUBRIC,
      SAMPLE_ESSAY,
    );
    expect(camelResult.ok).toBe(true);

    // Lowercase / padded errorCode normalization in both snake_case and camelCase
    const lowercaseSnake = JSON.parse(makeValidPayloadString(SAMPLE_ESSAY, false));
    lowercaseSnake.inline_annotations[0].errorCode = '  gr ';
    const normalizedSnake = parseAiGradeOutput(
      lowercaseSnake,
      PARAGRAPH_RUBRIC,
      SAMPLE_ESSAY,
    );
    expect(normalizedSnake.ok).toBe(true);
    if (normalizedSnake.ok) {
      expect(normalizedSnake.data.inlineAnnotations[0]?.errorCode).toBe('GR');
    }

    const lowercaseCamel = JSON.parse(makeValidPayloadString(SAMPLE_ESSAY, true));
    lowercaseCamel.inlineAnnotations[0].errorCode = ' voc ';
    const normalizedCamel = parseAiGradeOutput(
      lowercaseCamel,
      PARAGRAPH_RUBRIC,
      SAMPLE_ESSAY,
    );
    expect(normalizedCamel.ok).toBe(true);
    if (normalizedCamel.ok) {
      expect(normalizedCamel.data.inlineAnnotations[0]?.errorCode).toBe('VOC');
    }
  });

  it('rejects malformed JSON, mismatched quotes, surrogate splits, and invalid error codes', () => {
    expect(
      parseAiGradeOutput('{bad json', PARAGRAPH_RUBRIC, SAMPLE_ESSAY),
    ).toMatchObject({ ok: false, code: 'AI_INVALID_OUTPUT' });

    const brokenQuote = JSON.parse(makeValidPayloadString(SAMPLE_ESSAY, false));
    brokenQuote.inline_annotations[0].quote = 'wrong slice';
    expect(
      parseAiGradeOutput(JSON.stringify(brokenQuote), PARAGRAPH_RUBRIC, SAMPLE_ESSAY),
    ).toMatchObject({ ok: false, code: 'AI_INVALID_OUTPUT' });

    // Split surrogate pair inside 😀 (at index 9..11)
    const surrogateSplit = JSON.parse(makeValidPayloadString(SAMPLE_ESSAY, false));
    surrogateSplit.inline_annotations[0] = {
      id: 'ann-1',
      start: 10,
      end: 12,
      quote: SAMPLE_ESSAY.slice(10, 12),
      errorCode: 'GR',
      comment: 'Bad boundary',
      suggestion: '',
    };
    expect(
      parseAiGradeOutput(
        JSON.stringify(surrogateSplit),
        PARAGRAPH_RUBRIC,
        SAMPLE_ESSAY,
      ),
    ).toMatchObject({ ok: false, code: 'AI_INVALID_OUTPUT' });

    const badErrorCode = JSON.parse(makeValidPayloadString(SAMPLE_ESSAY, false));
    badErrorCode.inline_annotations[0].errorCode = 'NOT_A_CODE';
    expect(
      parseAiGradeOutput(
        JSON.stringify(badErrorCode),
        PARAGRAPH_RUBRIC,
        SAMPLE_ESSAY,
      ),
    ).toMatchObject({ ok: false, code: 'AI_INVALID_OUTPUT' });
  });

  it('builds deterministic grading prompts and computes UTC+7 quota windows', () => {
    const messages = buildAiGradingMessages({
      rubric: PARAGRAPH_RUBRIC,
      assignmentTitle: 'Week 4 Paragraph',
      moduleType: 'paragraph',
      promptConfig: {
        prompt: 'Discuss lifelong learning.',
        minWords: 120,
        maxWords: 150,
      },
      essayText: SAMPLE_ESSAY,
      essayTitle: 'Lifelong Learning',
    });

    expect(messages.systemPrompt).toContain('"task_response"');
    expect(messages.userPrompt).toContain('Week 4 Paragraph');
    expect(messages.userPrompt).toContain(SAMPLE_ESSAY);
    expect(messages.userPrompt).toContain(`length=${SAMPLE_ESSAY.length}`);

    // 2026-12-03T16:59:59.000Z is 2026-12-03T23:59:59+07:00
    const beforeMidnight = new Date('2026-12-03T16:59:59.000Z');
    const winBefore = getDailyQuotaWindow(beforeMidnight);
    expect(winBefore.dateKey).toBe('2026-12-03');
    expect(winBefore.start.toISOString()).toBe('2026-12-02T17:00:00.000Z');
    expect(winBefore.end.toISOString()).toBe('2026-12-03T17:00:00.000Z');
    expect(winBefore.retryAfterSec).toBe(1);

    // 2026-12-03T17:00:00.000Z is 2026-12-04T00:00:00+07:00
    const atMidnight = new Date('2026-12-03T17:00:00.000Z');
    const winAfter = getDailyQuotaWindow(atMidnight);
    expect(winAfter.dateKey).toBe('2026-12-04');
    expect(winAfter.retryAfterSec).toBe(86_400);

    // Invalid Date falls back safely without NaN
    const invalidWin = getDailyQuotaWindow(new Date('not-a-date'));
    expect(Number.isNaN(invalidWin.start.getTime())).toBe(false);
    expect(Number.isNaN(invalidWin.end.getTime())).toBe(false);
    expect(invalidWin.dateKey).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(invalidWin.retryAfterSec).toBeGreaterThanOrEqual(1);

    // Student quota checks (default 5, custom 0, teacher/admin unlimited)
    expect(
      evaluateDailyQuota({
        role: 'student',
        usedToday: 4,
        dailyQuota: 5,
        now: beforeMidnight,
      }),
    ).toMatchObject({ allowed: true, remaining: 1 });

    const exceeded = evaluateDailyQuota({
      role: 'student',
      usedToday: 5,
      dailyQuota: 5,
      now: beforeMidnight,
    });
    expect(exceeded.allowed).toBe(false);
    expect(exceeded.retryAfterSec).toBe(1);
    expect(exceeded.messages?.vi).toContain('5/5');
    expect(exceeded.messages?.en).toContain('5/5');

    const disabled = evaluateDailyQuota({
      role: 'student',
      usedToday: 0,
      dailyQuota: 0,
      now: beforeMidnight,
    });
    expect(disabled.allowed).toBe(false);
    expect(disabled.messages?.vi).toContain('0');

    expect(
      evaluateDailyQuota({
        role: 'teacher',
        usedToday: 99,
        dailyQuota: 0,
        now: beforeMidnight,
      }),
    ).toMatchObject({ allowed: true, unlimited: true });
    expect(
      evaluateDailyQuota({
        role: 'admin',
        usedToday: 99,
        dailyQuota: 0,
        now: beforeMidnight,
      }),
    ).toMatchObject({ allowed: true, unlimited: true });
  });

  it('supports Gemini (default), OpenAI, and Anthropic via fetch headers without leaking API keys', async () => {
    vi.stubEnv('AI_PROVIDER', '');
    vi.stubEnv('GEMINI_API_KEY', 'secret-gemini-key');
    const geminiFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          candidates: [
            { content: { parts: [{ text: '{"ok":true}' }] } },
          ],
          usageMetadata: { promptTokenCount: 110, candidatesTokenCount: 45 },
        }),
        { status: 200 },
      ),
    );
    const gemini = createAiGradingProvider({ fetchImpl: geminiFetch });
    expect(gemini).toBeInstanceOf(GeminiProvider);
    const gOut = await gemini.generateGrade({
      systemPrompt: 'sys',
      userPrompt: 'usr',
    });
    expect(gOut).toMatchObject({
      provider: 'gemini',
      rawText: '{"ok":true}',
      promptTokens: 110,
      completionTokens: 45,
    });
    const [gUrl, gInit] = geminiFetch.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(gUrl).not.toContain('secret-gemini-key');
    expect((gInit.headers as Record<string, string>)['x-goog-api-key']).toBe(
      'secret-gemini-key',
    );

    vi.stubEnv('AI_PROVIDER', 'openai');
    vi.stubEnv('OPENAI_API_KEY', 'secret-openai-key');
    const openaiFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: '{"ok":"openai"}' } }],
          usage: { prompt_tokens: 90, completion_tokens: 30 },
        }),
        { status: 200 },
      ),
    );
    const openai = createAiGradingProvider({ fetchImpl: openaiFetch });
    expect(openai).toBeInstanceOf(OpenAIProvider);
    const oOut = await openai.generateGrade({
      systemPrompt: 'sys',
      userPrompt: 'usr',
    });
    expect(oOut).toMatchObject({
      provider: 'openai',
      rawText: '{"ok":"openai"}',
      promptTokens: 90,
      completionTokens: 30,
    });
    const [, oInit] = openaiFetch.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect((oInit.headers as Record<string, string>).Authorization).toBe(
      'Bearer secret-openai-key',
    );

    vi.stubEnv('AI_PROVIDER', 'anthropic');
    vi.stubEnv('ANTHROPIC_API_KEY', 'secret-anthropic-key');
    const anthropicFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          content: [{ type: 'text', text: '{"ok":"claude"}' }],
          usage: { input_tokens: 120, output_tokens: 55 },
        }),
        { status: 200 },
      ),
    );
    const anthropic = createAiGradingProvider({ fetchImpl: anthropicFetch });
    expect(anthropic).toBeInstanceOf(AnthropicProvider);
    const aOut = await anthropic.generateGrade({
      systemPrompt: 'sys',
      userPrompt: 'usr',
    });
    expect(aOut).toMatchObject({
      provider: 'anthropic',
      rawText: '{"ok":"claude"}',
      promptTokens: 120,
      completionTokens: 55,
    });
    const [, aInit] = anthropicFetch.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect((aInit.headers as Record<string, string>)['x-api-key']).toBe(
      'secret-anthropic-key',
    );
  });

  it('maps missing key, timeout, and HTTP errors cleanly without exposing secrets', async () => {
    vi.stubEnv('AI_PROVIDER', 'gemini');
    vi.stubEnv('GEMINI_API_KEY', '');
    expect(() => createAiGradingProvider()).toThrowError(AiProviderError);
    try {
      createAiGradingProvider();
    } catch (err) {
      expect((err as AiProviderError).code).toBe('AI_PROVIDER_UNCONFIGURED');
      expect((err as AiProviderError).status).toBe(503);
    }

    vi.stubEnv('AI_PROVIDER', 'unknown_vendor');
    expect(() => createAiGradingProvider()).toThrowError(AiProviderError);

    const timeoutProvider = new GeminiProvider({
      apiKey: 'secret-key-xyz',
      fetchImpl: vi.fn(async () => {
        const err = new Error('The operation timed out');
        err.name = 'TimeoutError';
        throw err;
      }),
    });
    await expect(
      timeoutProvider.generateGrade({ systemPrompt: 's', userPrompt: 'u' }),
    ).rejects.toMatchObject({
      code: 'AI_PROVIDER_TIMEOUT',
      status: 504,
    });

    const httpErrorProvider = new OpenAIProvider({
      apiKey: 'secret-openai-xyz',
      fetchImpl: vi.fn(async () => new Response('Server error', { status: 500 })),
    });
    await expect(
      httpErrorProvider.generateGrade({ systemPrompt: 's', userPrompt: 'u' }),
    ).rejects.toMatchObject({
      code: 'AI_PROVIDER_ERROR',
      status: 502,
    });
  });

  it('filters Gemini thought parts and clamps timeoutMs within [1, 2_147_483_647] with instance default fallback', async () => {
    expect(resolveAiTimeoutMs(9_999_999_999)).toBe(MAX_AI_TIMEOUT_MS);
    expect(resolveAiTimeoutMs(0, 12_345)).toBe(12_345);
    expect(resolveAiTimeoutMs(Number.NaN, 12_345)).toBe(12_345);
    expect(resolveAiTimeoutMs(-5, 9_999_999_999)).toBe(MAX_AI_TIMEOUT_MS);

    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout');
    const geminiThinkingFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  { text: 'internal reasoning...', thought: true },
                  { text: '{"criteria_scores":[]}' },
                ],
              },
            },
          ],
        }),
        { status: 200 },
      ),
    );
    const gemini = new GeminiProvider({
      apiKey: 'secret-gemini',
      timeoutMs: 15_000,
      fetchImpl: geminiThinkingFetch,
    });
    const out = await gemini.generateGrade({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      timeoutMs: 0,
    });
    expect(out.rawText).toBe('{"criteria_scores":[]}');
    expect(timeoutSpy).toHaveBeenCalledWith(15_000);

    await gemini.generateGrade({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      timeoutMs: 9_999_999_999,
    });
    expect(timeoutSpy).toHaveBeenCalledWith(MAX_AI_TIMEOUT_MS);
    timeoutSpy.mockRestore();
  });

  it('supports aiInstantRelease in assignment promptConfig schemas and merge helper', () => {
    const created = assignmentPromptConfigSchema.parse({
      prompt: 'Write a paragraph.',
      aiInstantRelease: true,
    });
    expect(created).toEqual({
      prompt: 'Write a paragraph.',
      aiInstantRelease: true,
    });

    const patch = updatePromptConfigSchema.parse({ aiInstantRelease: false });
    const merged = mergeAssignmentPromptConfig(created, patch);
    expect(merged).toEqual({
      ok: true,
      data: { prompt: 'Write a paragraph.', aiInstantRelease: false },
    });

    const cleared = mergeAssignmentPromptConfig(
      created,
      updatePromptConfigSchema.parse({ aiInstantRelease: null }),
    );
    expect(cleared).toEqual({
      ok: true,
      data: { prompt: 'Write a paragraph.' },
    });
  });
});
