import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '@/components/providers/app-providers';
import { LanguageToggle } from '@/components/shell/language-toggle';
import { TeacherClassesClient } from '@/components/teacher/teacher-classes-client';
import type { ClassItem } from '@/lib/classes/queries';
import { MAX_ROSTER_CSV_BYTES } from '@/lib/classes/roster-csv';
import { CANONICAL_COURSES } from '@/lib/courses/catalog';

const mockRefresh = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: mockRefresh }),
}));

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

function makeClass(overrides: Partial<ClassItem> = {}): ClassItem {
  return {
    id: 'class-1',
    courseId: 'course-ck1',
    courseSlug: 'ck1',
    courseTitleVi: 'Tiếng Anh Cơ bản 1 (CK1)',
    courseTitleEn: 'General English 1 (CK1)',
    code: 'CK1-51',
    name: 'Tiếng Anh Cơ bản 1 - K51',
    joinCode: 'ABCD-2345',
    term: 'HK1 2026-2027',
    aiDailyQuota: 5,
    isActive: true,
    createdAt: '2026-11-30T08:00:00.000Z',
    updatedAt: '2026-11-30T08:00:00.000Z',
    teachers: [],
    ...overrides,
  };
}

function makeCsvFile(
  name: string,
  content: string,
  sizeOverride?: number,
): File {
  const file = new File([content], name, { type: 'text/csv;charset=utf-8' });
  Object.defineProperty(file, 'text', {
    value: async () => content,
    configurable: true,
  });
  if (sizeOverride !== undefined) {
    Object.defineProperty(file, 'size', {
      value: sizeOverride,
      configurable: true,
    });
  }
  return file;
}

describe('ClassRosterImportDialog and TeacherClassesClient CSV import workflow', () => {
  const originalFetch = globalThis.fetch;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    window.localStorage.clear();
    mockRefresh.mockReset();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it('shows Import CSV for assigned teachers, previews errors, prevents double-submit & undownloaded close, and exports UTF-8 BOM bytes', async () => {
    let resolveFetch!: (value: Response) => void;
    const fetchMock = vi.fn().mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const capturedBlobs: Blob[] = [];
    URL.createObjectURL = vi.fn((blob: Blob) => {
      capturedBlobs.push(blob);
      return 'blob:mock-url';
    });
    URL.revokeObjectURL = vi.fn();
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    render(
      <AppProviders>
        <LanguageToggle />
        <TeacherClassesClient
          initialClasses={[makeClass({ id: 'class/1?x=1' })]}
          courses={[...CANONICAL_COURSES]}
          availableTeachers={[]}
          canManage={false}
        />
      </AppProviders>,
    );

    const openBtn = screen.getByTestId('import-roster-open-class/1?x=1');
    expect(openBtn).toBeInTheDocument();
    fireEvent.click(openBtn);

    expect(screen.getByTestId('roster-import-dialog')).toBeInTheDocument();
    expect(screen.getByTestId('roster-import-confirm')).toBeDisabled();

    // 1. Upload CSV with missing required columns -> renders roster-header-error listing missing columns
    fireEvent.change(screen.getByTestId('roster-csv-file-input'), {
      target: {
        files: [makeCsvFile('missing.csv', 'full_name,email\nAn,a@example.com')],
      },
    });
    await waitFor(() => {
      expect(screen.getByTestId('roster-header-error')).toHaveTextContent(
        'student_code, username',
      );
    });
    expect(screen.getByTestId('roster-import-confirm')).toBeDisabled();

    // 2. Upload CSV with duplicate student_code & invalid email -> preview displays row errors
    const invalidCsv = [
      'full_name,student_code,username,email',
      'Nguyễn Thị Lan,HV01,ck1_51_hv01,',
      'Lỗi Trùng,HV01,ck1_51_hv02,invalid-email',
    ].join('\n');
    fireEvent.change(screen.getByTestId('roster-csv-file-input'), {
      target: { files: [makeCsvFile('invalid.csv', invalidCsv)] },
    });
    await waitFor(() => {
      expect(screen.getByTestId('roster-preview-table')).toBeInTheDocument();
    });
    expect(screen.getByTestId('roster-preview-valid')).toHaveTextContent('1');
    expect(screen.getByTestId('roster-preview-invalid')).toHaveTextContent(
      '1',
    );
    expect(screen.getByTestId('roster-preview-row-3')).toHaveTextContent(
      'Trùng mã HV trong file',
    );
    expect(screen.getByTestId('roster-preview-row-3')).toHaveTextContent(
      'Email không đúng định dạng',
    );
    expect(screen.getByTestId('roster-import-confirm')).toBeDisabled();

    // 3. Upload valid CSV -> then upload oversized CSV (>1MB) -> clears valid state and shows Reset button
    const validCsv = [
      'full_name,student_code,username,email',
      'Nguyễn Thị Lan,HV01,ck1_51_hv01,',
      'Trần Văn Nam,HV02,ck1_51_hv02,nam@example.com',
    ].join('\n');
    fireEvent.change(screen.getByTestId('roster-csv-file-input'), {
      target: { files: [makeCsvFile('valid.csv', validCsv)] },
    });
    await waitFor(() => {
      expect(screen.getByTestId('roster-import-confirm')).toBeEnabled();
    });

    fireEvent.change(screen.getByTestId('roster-csv-file-input'), {
      target: {
        files: [
          makeCsvFile('huge.csv', 'too-big', MAX_ROSTER_CSV_BYTES + 1024),
        ],
      },
    });
    await waitFor(() => {
      expect(screen.getByTestId('roster-header-error')).toHaveTextContent(
        '1 MB',
      );
    });
    expect(screen.getByTestId('roster-import-confirm')).toBeDisabled();
    expect(screen.getByTestId('roster-reset-button')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('roster-reset-button'));
    expect(screen.queryByTestId('roster-header-error')).not.toBeInTheDocument();

    // 4. Re-upload valid CSV and double-click Confirm quickly -> only 1 fetch sent with encoded classId
    fireEvent.change(screen.getByTestId('roster-csv-file-input'), {
      target: { files: [makeCsvFile('valid.csv', validCsv)] },
    });
    await waitFor(() => {
      expect(screen.getByTestId('roster-import-confirm')).toBeEnabled();
    });

    const confirmBtn = screen.getByTestId('roster-import-confirm');
    fireEvent.click(confirmBtn);
    fireEvent.click(confirmBtn);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/teacher/classes/class%2F1%3Fx%3D1/roster-import',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csvText: validCsv }),
      },
    );

    resolveFetch(
      new Response(
        JSON.stringify({
          import: {
            classId: 'class/1?x=1',
            classCode: 'CK1-51',
            className: 'Tiếng Anh Cơ bản 1 - K51',
            totalRows: 2,
            createdCount: 1,
            linkedCount: 1,
            alreadyEnrolledCount: 0,
            credentials: [
              {
                rowNumber: 2,
                fullName: 'Nguyễn Thị Lan',
                studentCode: 'HV01',
                username: 'ck1_51_hv01',
                email: null,
                tempPassword: 'TempPass99Xy',
                outcome: 'created',
              },
              {
                rowNumber: 3,
                fullName: 'Trần Văn Nam',
                studentCode: 'HV02',
                username: 'ck1_51_hv02',
                email: 'nam@example.com',
                tempPassword: null,
                outcome: 'linked',
              },
            ],
          },
        }),
        { status: 200 },
      ),
    );

    await waitFor(() => {
      expect(screen.getByTestId('roster-import-result')).toBeInTheDocument();
    });
    expect(mockRefresh).toHaveBeenCalled();
    expect(screen.getByTestId('roster-onetime-warning')).toBeInTheDocument();

    // 5. Pressing Escape or Close before downloading credentials shows discard confirmation
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByTestId('roster-discard-confirm')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('roster-discard-stay'));
    expect(
      screen.queryByTestId('roster-discard-confirm'),
    ).not.toBeInTheDocument();

    // 6. Download credentials -> raw UTF-8 BOM bytes [0xEF, 0xBB, 0xBF] verified, then dialog closes cleanly
    fireEvent.click(screen.getByTestId('roster-download-credentials'));
    expect(capturedBlobs).toHaveLength(1);
    const rawBuffer = await new Promise<ArrayBuffer>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.readAsArrayBuffer(capturedBlobs[0]);
    });
    const bytes = new Uint8Array(rawBuffer);
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    const exportedText = new TextDecoder('utf-8').decode(bytes.slice(3));
    expect(exportedText).toContain(
      'full_name,student_code,username,temp_password',
    );
    expect(exportedText).toContain(
      'Nguyễn Thị Lan,HV01,ck1_51_hv01,TempPass99Xy',
    );
    expect(exportedText).toContain('Trần Văn Nam,HV02,ck1_51_hv02,');
    expect(anchorClickSpy).toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('roster-import-done'));
    expect(
      screen.queryByTestId('roster-import-dialog'),
    ).not.toBeInTheDocument();

    anchorClickSpy.mockRestore();
  });

  it('displays bilingual EN labels and surfaces 401 UNAUTHORIZED and 409 USER_ROLE_CONFLICT errors cleanly', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'UNAUTHORIZED' }), {
          status: 401,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: 'USER_ROLE_CONFLICT',
            rowNumber: 2,
            username: 'teacher_lan',
          }),
          { status: 409 },
        ),
      );
    globalThis.fetch = fetchMock as typeof fetch;

    render(
      <AppProviders>
        <LanguageToggle />
        <TeacherClassesClient
          initialClasses={[makeClass()]}
          courses={[...CANONICAL_COURSES]}
          availableTeachers={[]}
          canManage={true}
        />
      </AppProviders>,
    );

    fireEvent.click(screen.getByTestId('language-toggle'));
    fireEvent.click(screen.getByTestId('import-roster-open-class-1'));

    expect(
      screen.getByRole('heading', { name: 'Bulk Import Class Roster from CSV' }),
    ).toBeInTheDocument();

    const csv = 'full_name,student_code,username\nCô Lan,HV01,teacher_lan';
    fireEvent.change(screen.getByTestId('roster-csv-file-input'), {
      target: { files: [makeCsvFile('conflict.csv', csv)] },
    });

    await waitFor(() => {
      expect(screen.getByTestId('roster-import-confirm')).toBeEnabled();
    });

    fireEvent.click(screen.getByTestId('roster-import-confirm'));
    await waitFor(() => {
      expect(screen.getByTestId('roster-api-error')).toHaveTextContent(
        'Your session has expired',
      );
    });

    fireEvent.click(screen.getByTestId('roster-import-confirm'));
    await waitFor(() => {
      expect(screen.getByTestId('roster-api-error')).toHaveTextContent(
        'conflicts with an existing teacher or admin account',
      );
    });
    expect(screen.getByTestId('roster-api-error')).toHaveTextContent(
      '(#2 · teacher_lan)',
    );
  });
});
