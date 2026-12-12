export const AI_PROVIDER_LIST = ['gemini', 'openai', 'anthropic'] as const;

export type AiProviderId = (typeof AI_PROVIDER_LIST)[number];

export const DEFAULT_AI_PROVIDER: AiProviderId = 'openai';
export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
export const DEFAULT_OPENAI_MODEL = 'gpt-4o';
export const DEFAULT_ANTHROPIC_MODEL = 'claude-sonnet-4-6';

export const RECOMMENDED_AI_MODELS: Record<AiProviderId, readonly string[]> = {
  gemini: [
    DEFAULT_GEMINI_MODEL,
    'gemini-4-hydrogen',
    'gemini-2.5-pro',
    'gemini-2.0-flash',
  ],
  openai: [DEFAULT_OPENAI_MODEL, 'gpt-4o-mini', 'gpt-4.1', 'gpt-4.1-mini'],
  anthropic: [DEFAULT_ANTHROPIC_MODEL, 'claude-opus-4-6', 'claude-haiku-4-5'],
} as const;

export const AI_MODEL_NAME_REGEX = /^[a-zA-Z0-9._:/-]{1,100}$/;

/**
 * Validates AI model identifier against safe character whitelist and path-traversal/SSRF patterns.
 */
export function isValidAiModelName(model: string): boolean {
  const trimmed = model.trim();
  return (
    AI_MODEL_NAME_REGEX.test(trimmed) &&
    !trimmed.includes('..') &&
    !trimmed.includes('//') &&
    !trimmed.startsWith('/') &&
    !trimmed.startsWith(':')
  );
}
