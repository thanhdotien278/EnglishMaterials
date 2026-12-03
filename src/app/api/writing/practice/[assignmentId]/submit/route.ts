import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { NO_STORE_HEADERS } from '@/lib/rbac';
import { parseWritingPracticeRouteRequest } from '@/lib/writing/practice-route';
import { submitWritingPractice } from '@/lib/writing/practice-service';
import { practiceSubmitPayloadSchema } from '@/lib/writing/practice-telemetry';

interface PracticeRouteContext {
  params: Promise<{ assignmentId: string }>;
}

export async function POST(request: Request, context: PracticeRouteContext) {
  const parsed = await parseWritingPracticeRouteRequest(
    request,
    practiceSubmitPayloadSchema,
  );
  if (!parsed.ok) {
    return parsed.response;
  }

  const { assignmentId } = await context.params;
  const result = await submitWritingPractice(
    parsed.viewer,
    assignmentId,
    parsed.data,
    { prevalidated: true },
  );

  if (!result.ok) {
    return NextResponse.json(
      { error: result.code },
      { status: result.status, headers: NO_STORE_HEADERS },
    );
  }

  try {
    revalidatePath('/writing/practice');
    revalidatePath(`/writing/practice/${encodeURIComponent(assignmentId.trim())}`);
    revalidatePath('/my-results');
    revalidatePath('/teacher/grading');
  } catch {
    // Ignore outside Next.js request context (e.g. unit test runtimes).
  }

  return NextResponse.json(
    { submission: result.data },
    { status: 201, headers: NO_STORE_HEADERS },
  );
}
