import { NextResponse } from 'next/server';
import { listClassesForUser } from '@/lib/classes/queries';
import {
  buildReportCsvFilename,
  generateReportCsv,
  toClientTeacherReportsPayload,
} from '@/lib/grading/analytics';
import { getTeacherReportsData } from '@/lib/grading/reports-service';
import { normalizeLocale } from '@/lib/i18n/messages';
import { normalizeRole } from '@/lib/navigation';
import {
  canAccessClass,
  ForbiddenError,
  isAuthError,
  NO_STORE_HEADERS,
  requireRole,
  toAuthErrorResponse,
} from '@/lib/rbac';

export async function GET(request: Request) {
  try {
    const session = await requireRole(['teacher', 'admin']);
    const role =
      normalizeRole(session.user.role) === 'admin' ? 'admin' : 'teacher';

    const { searchParams } = new URL(request.url);
    const rawClassId = searchParams.get('classId')?.trim();
    const classId = rawClassId && rawClassId.length > 0 ? rawClassId : undefined;
    const rawAssignmentId = searchParams.get('assignmentId')?.trim();
    const assignmentId =
      rawAssignmentId && rawAssignmentId.length > 0
        ? rawAssignmentId
        : undefined;
    const rawFormat = searchParams.get('format')?.trim().toLowerCase() || 'json';

    if (rawFormat !== 'json' && rawFormat !== 'csv') {
      return NextResponse.json(
        { error: 'INVALID_FORMAT' },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    const locale = normalizeLocale(
      searchParams.get('locale')?.trim().toLowerCase(),
    );

    const classResult = await listClassesForUser({
      id: session.user.id,
      role,
    });
    if (classResult.status === 'error') {
      return NextResponse.json(
        { error: 'DATABASE_UNAVAILABLE' },
        { status: 503, headers: NO_STORE_HEADERS },
      );
    }

    if (classId) {
      const allowed = await canAccessClass(session.user, classId, {
        mode: 'manage',
        assignedClassIds: classResult.classes.map((item) => item.id),
      });
      if (!allowed) {
        throw new ForbiddenError();
      }
    }

    const result = await getTeacherReportsData(
      { id: session.user.id, role },
      {
        classId,
        assignmentId,
        preloadedClasses: classResult.classes,
      },
    );

    if (result.status === 'forbidden') {
      return NextResponse.json(
        { error: 'FORBIDDEN' },
        { status: 403, headers: NO_STORE_HEADERS },
      );
    }

    if (result.status === 'not_found') {
      return NextResponse.json(
        { error: result.code },
        { status: 404, headers: NO_STORE_HEADERS },
      );
    }

    if (result.status === 'bad_request') {
      return NextResponse.json(
        { error: result.code },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    if (result.status === 'db_error') {
      return NextResponse.json(
        { error: 'DATABASE_UNAVAILABLE' },
        { status: 503, headers: NO_STORE_HEADERS },
      );
    }

    if (rawFormat === 'csv') {
      if (!result.data.report) {
        return NextResponse.json(
          { error: 'NO_REPORT_DATA' },
          { status: 400, headers: NO_STORE_HEADERS },
        );
      }

      const csvContent = generateReportCsv(result.data.report, locale);
      const filename = buildReportCsvFilename(
        result.data.report.classInfo.code,
        result.data.report.assignment.title,
      );

      return new NextResponse(Buffer.from(csvContent, 'utf8'), {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'X-Content-Type-Options': 'nosniff',
          ...NO_STORE_HEADERS,
        },
      });
    }

    return NextResponse.json(toClientTeacherReportsPayload(result.data), {
      headers: NO_STORE_HEADERS,
    });
  } catch (error) {
    if (isAuthError(error)) {
      return toAuthErrorResponse(error);
    }
    throw error;
  }
}
