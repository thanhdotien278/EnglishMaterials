import { NextResponse } from 'next/server';
import { NO_STORE_HEADERS } from '@/lib/rbac';
import { parseWritingPracticeRouteRequest } from '@/lib/writing/practice-route';
import { saveWritingPracticeDraft } from '@/lib/writing/practice-service';
import { practiceDraftPayloadSchema } from '@/lib/writing/practice-telemetry';

interface PracticeRouteContext {
  params: Promise<{ assignmentId: string }>;
}

export async function PUT(request: Request, context: PracticeRouteContext) {
  const parsed = await parseWritingPracticeRouteRequest(
    request,
    practiceDraftPayloadSchema,
  );
  if (!parsed.ok) {
    return parsed.response;
  }

  const { assignmentId } = await context.params;
  const result = await saveWritingPracticeDraft(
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

  return NextResponse.json(
    { draft: result.data },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}
