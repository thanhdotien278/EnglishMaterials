import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AI_PROVIDER_NAMES } from '@/db/schema/lms';
import { getAiGradingErrorMessages } from '@/lib/ai/grading';
import { isValidAiModelName } from '@/lib/ai/models';
import { isAiProviderError, testAiProviderConnection } from '@/lib/ai/provider';
import { getRuntimeAiConfig } from '@/lib/ai/runtime-config';
import { isAllowedRequestOrigin } from '@/lib/auth-helpers';
import {
  isAuthError,
  NO_STORE_HEADERS,
  requireRole,
  toAuthErrorResponse,
} from '@/lib/rbac';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const testConnectionSchema = z.object({
  provider: z.enum(AI_PROVIDER_NAMES, { error: 'INVALID_AI_PROVIDER' }),
  model: z
    .string({ error: 'INVALID_AI_MODEL' })
    .trim()
    .refine(isValidAiModelName, 'INVALID_AI_MODEL')
    .optional(),
});

export async function POST(request: Request) {
  if (!isAllowedRequestOrigin(request)) {
    return NextResponse.json(
      { error: 'FORBIDDEN_ORIGIN' },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  try {
    await requireRole(['admin']);
  } catch (error) {
    if (isAuthError(error)) {
      return toAuthErrorResponse(error);
    }
    throw error;
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'INVALID_JSON' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = testConnectionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'VALIDATION_ERROR',
        issues: parsed.error.issues.map((issue) => ({
          path:
            issue.path.length > 0 ? issue.path.map(String).join('.') : 'body',
          message: issue.message,
        })),
      },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const { provider, model: requestedModel } = parsed.data;
  const runtimeConfig = await getRuntimeAiConfig();
  const providerConfig = runtimeConfig.providers[provider];
  const effectiveModel = requestedModel ?? providerConfig.model;

  if (!providerConfig.apiKey) {
    return NextResponse.json(
      {
        ok: false,
        error: 'AI_PROVIDER_UNCONFIGURED',
        message: getAiGradingErrorMessages('AI_PROVIDER_UNCONFIGURED'),
        provider,
        model: effectiveModel,
        keySource: providerConfig.keySource,
      },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  const startedAt = Date.now();
  try {
    const result = await testAiProviderConnection({
      provider,
      model: effectiveModel,
      apiKey: providerConfig.apiKey,
    });

    return NextResponse.json(
      {
        ok: true,
        provider: result.provider,
        model: result.model,
        keySource: providerConfig.keySource,
        latencyMs: result.latencyMs,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    if (isAiProviderError(error)) {
      return NextResponse.json(
        {
          ok: false,
          error: error.code,
          detail: error.message,
          message: getAiGradingErrorMessages(error.code),
          provider,
          model: effectiveModel,
          keySource: providerConfig.keySource,
          latencyMs,
        },
        { status: error.status, headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(
      {
        ok: false,
        error: 'AI_PROVIDER_ERROR',
        message: getAiGradingErrorMessages('AI_PROVIDER_ERROR'),
        provider,
        model: effectiveModel,
        keySource: providerConfig.keySource,
        latencyMs,
      },
      { status: 502, headers: NO_STORE_HEADERS },
    );
  }
}
