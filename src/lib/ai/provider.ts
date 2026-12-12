import { AI_PROVIDER_NAMES, type AiProviderName } from '@/db/schema/lms';
import {
  AI_MODEL_NAME_REGEX,
  DEFAULT_AI_PROVIDER,
  DEFAULT_ANTHROPIC_MODEL,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_OPENAI_MODEL,
  isValidAiModelName,
  RECOMMENDED_AI_MODELS,
} from '@/lib/ai/models';

export {
  AI_MODEL_NAME_REGEX,
  DEFAULT_AI_PROVIDER,
  DEFAULT_ANTHROPIC_MODEL,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_OPENAI_MODEL,
  isValidAiModelName,
  RECOMMENDED_AI_MODELS,
};

export const DEFAULT_AI_TIMEOUT_MS = 55_000;
export const MAX_AI_TIMEOUT_MS = 2_147_483_647;

export type AiProviderErrorCode =
  'AI_PROVIDER_UNCONFIGURED' | 'AI_PROVIDER_TIMEOUT' | 'AI_PROVIDER_ERROR';

export class AiProviderError extends Error {
  readonly code: AiProviderErrorCode;
  readonly status: 502 | 503 | 504;
  readonly provider?: AiProviderName;

  constructor(
    code: AiProviderErrorCode,
    status: 502 | 503 | 504,
    message: string,
    provider?: AiProviderName,
  ) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.status = status;
    this.provider = provider;
  }
}

export function isAiProviderError(error: unknown): error is AiProviderError {
  return error instanceof AiProviderError;
}

export interface AiGenerateGradeInput {
  systemPrompt: string;
  userPrompt: string;
  timeoutMs?: number;
}

export interface AiGenerateGradeOutput {
  provider: AiProviderName;
  model: string;
  rawText: string;
  promptTokens: number | null;
  completionTokens: number | null;
  tokensUsed: number;
}

export interface AiGradingProvider {
  readonly name: AiProviderName;
  readonly model: string;
  generateGrade(input: AiGenerateGradeInput): Promise<AiGenerateGradeOutput>;
}

export interface AiProviderOptions {
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface CreateAiGradingProviderOptions extends AiProviderOptions {
  provider?: string;
}

function normalizeOptionalNonNegativeInt(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.trunc(value)
    : null;
}

function resolveTokensUsed(
  rawTotalTokens: unknown,
  promptTokens: number | null,
  completionTokens: number | null,
): number {
  const explicitTotal = normalizeOptionalNonNegativeInt(rawTotalTokens);
  if (explicitTotal !== null) {
    return explicitTotal;
  }
  return Math.max(0, (promptTokens ?? 0) + (completionTokens ?? 0));
}

function resolveAiModelName(
  explicitModel: string | undefined,
  envModel: string | undefined,
  defaultModel: string,
  provider: AiProviderName,
): string {
  if (explicitModel !== undefined) {
    const trimmedExplicit = explicitModel.trim();
    if (trimmedExplicit.length > 0) {
      if (!isValidAiModelName(trimmedExplicit)) {
        throw new AiProviderError(
          'AI_PROVIDER_UNCONFIGURED',
          503,
          `Invalid model configuration for ${provider}.`,
          provider,
        );
      }
      return trimmedExplicit;
    }
  }

  const trimmedEnv = envModel?.trim() ?? '';
  if (trimmedEnv.length > 0) {
    if (!isValidAiModelName(trimmedEnv)) {
      throw new AiProviderError(
        'AI_PROVIDER_UNCONFIGURED',
        503,
        `Invalid model configuration for ${provider}.`,
        provider,
      );
    }
    return trimmedEnv;
  }

  return defaultModel;
}

function clampAiTimeoutMs(value: number): number {
  return Math.min(MAX_AI_TIMEOUT_MS, Math.max(1, Math.trunc(value)));
}

export function resolveAiTimeoutMs(
  overrideMs?: number,
  fallbackMs?: number,
): number {
  if (
    typeof overrideMs === 'number' &&
    Number.isFinite(overrideMs) &&
    overrideMs > 0
  ) {
    return clampAiTimeoutMs(overrideMs);
  }
  if (
    typeof fallbackMs === 'number' &&
    Number.isFinite(fallbackMs) &&
    fallbackMs > 0
  ) {
    return clampAiTimeoutMs(fallbackMs);
  }
  const envRaw = process.env.AI_TIMEOUT_MS?.trim();
  if (envRaw) {
    const parsed = Number(envRaw);
    if (Number.isFinite(parsed) && parsed > 0) {
      return clampAiTimeoutMs(parsed);
    }
  }
  return DEFAULT_AI_TIMEOUT_MS;
}

export function resolveConfiguredAiProviderName(
  rawProvider?: string | null,
): AiProviderName {
  const candidate = (
    rawProvider ??
    process.env.AI_PROVIDER ??
    DEFAULT_AI_PROVIDER
  )
    .trim()
    .toLowerCase();

  if (!candidate) {
    return DEFAULT_AI_PROVIDER;
  }

  if ((AI_PROVIDER_NAMES as readonly string[]).includes(candidate)) {
    return candidate as AiProviderName;
  }

  throw new AiProviderError(
    'AI_PROVIDER_UNCONFIGURED',
    503,
    `Unsupported AI_PROVIDER "${candidate}".`,
  );
}

function isTimeoutFailure(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('name' in error)) {
    return false;
  }
  const errorName = (error as { name?: unknown }).name;
  return errorName === 'TimeoutError' || errorName === 'AbortError';
}

async function postJsonToProvider(params: {
  provider: AiProviderName;
  url: string;
  headers: Record<string, string>;
  body: unknown;
  timeoutMs: number;
  fetchImpl: typeof fetch;
}): Promise<unknown> {
  const signal = AbortSignal.timeout(params.timeoutMs);

  let response: Response;
  try {
    response = await params.fetchImpl(params.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...params.headers,
      },
      body: JSON.stringify(params.body),
      signal,
    });
  } catch (error) {
    if (isTimeoutFailure(error)) {
      throw new AiProviderError(
        'AI_PROVIDER_TIMEOUT',
        504,
        `${params.provider} request timed out after ${params.timeoutMs}ms.`,
        params.provider,
      );
    }
    throw new AiProviderError(
      'AI_PROVIDER_ERROR',
      502,
      `${params.provider} network request failed.`,
      params.provider,
    );
  }

  if (!response.ok) {
    await Promise.resolve(response.body?.cancel()).catch(() => {});
    if (response.status === 408 || response.status === 504) {
      throw new AiProviderError(
        'AI_PROVIDER_TIMEOUT',
        504,
        `${params.provider} upstream timeout (${response.status}).`,
        params.provider,
      );
    }
    throw new AiProviderError(
      'AI_PROVIDER_ERROR',
      502,
      `${params.provider} returned HTTP ${response.status}.`,
      params.provider,
    );
  }

  try {
    return await response.json();
  } catch {
    throw new AiProviderError(
      'AI_PROVIDER_ERROR',
      502,
      `${params.provider} returned malformed JSON response.`,
      params.provider,
    );
  }
}

const GEMINI_THINKING_LEVEL_MODEL_REGEX =
  /^(?:models\/)?gemini-[34](?:[.-]|$)/i;
const GEMINI_NO_TEMPERATURE_MODEL_REGEX = /^(?:models\/)?gemini-4(?:[.-]|$)/i;

function buildGeminiGenerationConfig(model: string): Record<string, unknown> {
  const config: Record<string, unknown> = {
    responseMimeType: 'application/json',
  };
  if (!GEMINI_NO_TEMPERATURE_MODEL_REGEX.test(model)) {
    config.temperature = 0.2;
  }
  if (GEMINI_THINKING_LEVEL_MODEL_REGEX.test(model)) {
    config.thinkingConfig = { thinkingLevel: 'LOW' };
  }
  return config;
}

export class GeminiProvider implements AiGradingProvider {
  readonly name: AiProviderName = 'gemini';
  readonly model: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly defaultTimeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: AiProviderOptions = {}) {
    this.apiKey = (options.apiKey ?? process.env.GEMINI_API_KEY ?? '').trim();
    this.model = resolveAiModelName(
      options.model,
      process.env.GEMINI_MODEL,
      DEFAULT_GEMINI_MODEL,
      this.name,
    );
    this.baseUrl = (
      options.baseUrl ?? 'https://generativelanguage.googleapis.com/v1beta'
    ).replace(/\/+$/, '');
    this.defaultTimeoutMs = resolveAiTimeoutMs(options.timeoutMs);
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
  }

  async generateGrade(
    input: AiGenerateGradeInput,
  ): Promise<AiGenerateGradeOutput> {
    if (!this.apiKey) {
      throw new AiProviderError(
        'AI_PROVIDER_UNCONFIGURED',
        503,
        'Gemini API key is not configured.',
        this.name,
      );
    }

    const url = `${this.baseUrl}/models/${encodeURIComponent(this.model)}:generateContent`;
    const payload = (await postJsonToProvider({
      provider: this.name,
      url,
      headers: {
        'x-goog-api-key': this.apiKey,
      },
      body: {
        systemInstruction: {
          parts: [{ text: input.systemPrompt }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: input.userPrompt }],
          },
        ],
        generationConfig: buildGeminiGenerationConfig(this.model),
      },
      timeoutMs: resolveAiTimeoutMs(input.timeoutMs, this.defaultTimeoutMs),
      fetchImpl: this.fetchImpl,
    })) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: unknown; thought?: unknown }>;
        };
      }>;
      usageMetadata?: {
        promptTokenCount?: unknown;
        candidatesTokenCount?: unknown;
        totalTokenCount?: unknown;
      };
    };

    const parts = payload?.candidates?.[0]?.content?.parts;
    const rawText = Array.isArray(parts)
      ? parts
          .filter(
            (part) => part?.thought !== true && typeof part?.text === 'string',
          )
          .map((part) => part.text as string)
          .join('')
          .trim()
      : '';

    if (!rawText) {
      throw new AiProviderError(
        'AI_PROVIDER_ERROR',
        502,
        'Gemini returned an empty response.',
        this.name,
      );
    }

    const promptTokens = normalizeOptionalNonNegativeInt(
      payload?.usageMetadata?.promptTokenCount,
    );
    const completionTokens = normalizeOptionalNonNegativeInt(
      payload?.usageMetadata?.candidatesTokenCount,
    );

    return {
      provider: this.name,
      model: this.model,
      rawText,
      promptTokens,
      completionTokens,
      tokensUsed: resolveTokensUsed(
        payload?.usageMetadata?.totalTokenCount,
        promptTokens,
        completionTokens,
      ),
    };
  }
}

export class OpenAIProvider implements AiGradingProvider {
  readonly name: AiProviderName = 'openai';
  readonly model: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly defaultTimeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: AiProviderOptions = {}) {
    this.apiKey = (options.apiKey ?? process.env.OPENAI_API_KEY ?? '').trim();
    this.model = resolveAiModelName(
      options.model,
      process.env.OPENAI_MODEL,
      DEFAULT_OPENAI_MODEL,
      this.name,
    );
    this.baseUrl = (options.baseUrl ?? 'https://api.openai.com/v1').replace(
      /\/+$/,
      '',
    );
    this.defaultTimeoutMs = resolveAiTimeoutMs(options.timeoutMs);
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
  }

  async generateGrade(
    input: AiGenerateGradeInput,
  ): Promise<AiGenerateGradeOutput> {
    if (!this.apiKey) {
      throw new AiProviderError(
        'AI_PROVIDER_UNCONFIGURED',
        503,
        'OpenAI API key is not configured.',
        this.name,
      );
    }

    const url = `${this.baseUrl}/chat/completions`;
    const payload = (await postJsonToProvider({
      provider: this.name,
      url,
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: {
        model: this.model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: input.systemPrompt },
          { role: 'user', content: input.userPrompt },
        ],
      },
      timeoutMs: resolveAiTimeoutMs(input.timeoutMs, this.defaultTimeoutMs),
      fetchImpl: this.fetchImpl,
    })) as {
      choices?: Array<{
        message?: {
          content?: unknown;
        };
      }>;
      usage?: {
        prompt_tokens?: unknown;
        completion_tokens?: unknown;
        total_tokens?: unknown;
      };
    };

    const content = payload?.choices?.[0]?.message?.content;
    const rawText = typeof content === 'string' ? content.trim() : '';

    if (!rawText) {
      throw new AiProviderError(
        'AI_PROVIDER_ERROR',
        502,
        'OpenAI returned an empty response.',
        this.name,
      );
    }

    const promptTokens = normalizeOptionalNonNegativeInt(
      payload?.usage?.prompt_tokens,
    );
    const completionTokens = normalizeOptionalNonNegativeInt(
      payload?.usage?.completion_tokens,
    );

    return {
      provider: this.name,
      model: this.model,
      rawText,
      promptTokens,
      completionTokens,
      tokensUsed: resolveTokensUsed(
        payload?.usage?.total_tokens,
        promptTokens,
        completionTokens,
      ),
    };
  }
}

export class AnthropicProvider implements AiGradingProvider {
  readonly name: AiProviderName = 'anthropic';
  readonly model: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly defaultTimeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: AiProviderOptions = {}) {
    this.apiKey = (
      options.apiKey ??
      process.env.ANTHROPIC_API_KEY ??
      ''
    ).trim();
    this.model = resolveAiModelName(
      options.model,
      process.env.ANTHROPIC_MODEL,
      DEFAULT_ANTHROPIC_MODEL,
      this.name,
    );
    this.baseUrl = (options.baseUrl ?? 'https://api.anthropic.com/v1').replace(
      /\/+$/,
      '',
    );
    this.defaultTimeoutMs = resolveAiTimeoutMs(options.timeoutMs);
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
  }

  async generateGrade(
    input: AiGenerateGradeInput,
  ): Promise<AiGenerateGradeOutput> {
    if (!this.apiKey) {
      throw new AiProviderError(
        'AI_PROVIDER_UNCONFIGURED',
        503,
        'Anthropic API key is not configured.',
        this.name,
      );
    }

    const url = `${this.baseUrl}/messages`;
    const payload = (await postJsonToProvider({
      provider: this.name,
      url,
      headers: {
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: {
        model: this.model,
        max_tokens: 4096,
        temperature: 0.2,
        system: input.systemPrompt,
        messages: [{ role: 'user', content: input.userPrompt }],
      },
      timeoutMs: resolveAiTimeoutMs(input.timeoutMs, this.defaultTimeoutMs),
      fetchImpl: this.fetchImpl,
    })) as {
      content?: Array<{
        type?: unknown;
        text?: unknown;
      }>;
      usage?: {
        input_tokens?: unknown;
        output_tokens?: unknown;
      };
    };

    const blocks = payload?.content;
    const rawText = Array.isArray(blocks)
      ? blocks
          .filter(
            (block) =>
              block?.type === 'text' && typeof block?.text === 'string',
          )
          .map((block) => block.text as string)
          .join('')
          .trim()
      : '';

    if (!rawText) {
      throw new AiProviderError(
        'AI_PROVIDER_ERROR',
        502,
        'Anthropic returned an empty response.',
        this.name,
      );
    }

    const promptTokens = normalizeOptionalNonNegativeInt(
      payload?.usage?.input_tokens,
    );
    const completionTokens = normalizeOptionalNonNegativeInt(
      payload?.usage?.output_tokens,
    );

    return {
      provider: this.name,
      model: this.model,
      rawText,
      promptTokens,
      completionTokens,
      tokensUsed: resolveTokensUsed(undefined, promptTokens, completionTokens),
    };
  }
}

export function createAiGradingProvider(
  options: CreateAiGradingProviderOptions = {},
): AiGradingProvider {
  const providerName = resolveConfiguredAiProviderName(options.provider);

  if (providerName === 'gemini') {
    const key = (options.apiKey ?? process.env.GEMINI_API_KEY ?? '').trim();
    if (!key) {
      throw new AiProviderError(
        'AI_PROVIDER_UNCONFIGURED',
        503,
        'GEMINI_API_KEY is not configured.',
        'gemini',
      );
    }
    return new GeminiProvider({ ...options, apiKey: key });
  }

  if (providerName === 'openai') {
    const key = (options.apiKey ?? process.env.OPENAI_API_KEY ?? '').trim();
    if (!key) {
      throw new AiProviderError(
        'AI_PROVIDER_UNCONFIGURED',
        503,
        'OPENAI_API_KEY is not configured.',
        'openai',
      );
    }
    return new OpenAIProvider({ ...options, apiKey: key });
  }

  const key = (options.apiKey ?? process.env.ANTHROPIC_API_KEY ?? '').trim();
  if (!key) {
    throw new AiProviderError(
      'AI_PROVIDER_UNCONFIGURED',
      503,
      'ANTHROPIC_API_KEY is not configured.',
      'anthropic',
    );
  }
  return new AnthropicProvider({ ...options, apiKey: key });
}

export interface AiConnectionTestResult {
  ok: true;
  provider: AiProviderName;
  model: string;
  latencyMs: number;
}

/**
 * Performs a lightweight live health check against the selected AI provider and model.
 */
export async function testAiProviderConnection(
  options: CreateAiGradingProviderOptions & { timeoutMs?: number },
): Promise<AiConnectionTestResult> {
  const timeoutMs = options.timeoutMs ?? 20_000;
  const provider = createAiGradingProvider({
    ...options,
    timeoutMs,
  });
  const startedAt = Date.now();
  await provider.generateGrade({
    systemPrompt: 'Return strictly valid JSON: {"ok":true}',
    userPrompt: 'Connection check. Reply with {"ok":true}.',
    timeoutMs,
  });
  return {
    ok: true,
    provider: provider.name,
    model: provider.model,
    latencyMs: Math.max(1, Date.now() - startedAt),
  };
}
