import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '@/components/providers/app-providers';
import { LanguageToggle } from '@/components/shell/language-toggle';
import { TeacherClassesClient } from '@/components/teacher/teacher-classes-client';
import type { ClassItem } from '@/lib/classes/queries';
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

function makeCsvFile(name: string, content: string): File {
  const file = new File([content], name, { type: 'text/csv;charset=utf-8' });
  Object.defineProperty(file, 'text', {
    value: async () => content,
    configurable: true,
  });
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

  it('shows Import CSV for assigned teachers, previews valid and invalid rows, imports valid CSV, and exports UTF-8 BOM credentials sheet', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          import: {
            classId: 'class-1',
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
          initialClasses={[makeClass()]}
          courses={[...CANONICAL_COURSES]}
          availableTeachers={[]}
          canManage={false}
        />
      </AppProviders>,
    );

    const openBtn = screen.getByTestId('import-roster-open-class-1');
    expect(openBtn).toBeInTheDocument();
    fireEvent.click(openBtn);

    expect(screen.getByTestId('roster-import-dialog')).toBeInTheDocument();
    expect(screen.getByTestId('roster-import-confirm')).toBeDisabled();

    // 1. Upload CSV containing an invalid row -> preview displays error and keeps Confirm disabled
    const invalidCsv = [
      'full_name,student_code,username,email',
      'Nguyễn Thị Lan,HV01,ck1_51_hv01,',
      'Lỗi Email,HV02,ck1_51_hv02,invalid-email',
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
      'Email không đúng định dạng',
    );
    expect(screen.getByTestId('roster-import-confirm')).toBeDisabled();

    // 2. Upload valid CSV -> Confirm enables and posts to roster-import endpoint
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

    fireEvent.click(screen.getByTestId('roster-import-confirm'));

    await waitFor(() => {
      expect(screen.getByTestId('roster-import-result')).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/teacher/classes/class-1/roster-import',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csvText: validCsv }),
      },
    );
    expect(mockRefresh).toHaveBeenCalled();
    expect(screen.getByTestId('roster-created-count')).toHaveTextContent('1');
    expect(screen.getByTestId('roster-linked-count')).toHaveTextContent('1');
    expect(screen.getByTestId('roster-result-table')).toHaveTextContent(
      'TempPass99Xy',
    );

    // 3. Download initial credentials sheet -> UTF-8 BOM CSV with 4 expected columns
    fireEvent.click(screen.getByTestId('roster-download-credentials'));
    expect(capturedBlobs).toHaveLength(1);
    const exportedText = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.readAsText(capturedBlobs[0], 'utf-8');
    });
    expect(exportedText).toContain(
      'full_name,student_code,username,temp_password',
    );
    expect(exportedText).toContain(
      'Nguyễn Thị Lan,HV01,ck1_51_hv01,TempPass99Xy',
    );
    expect(exportedText).toContain('Trần Văn Nam,HV02,ck1_51_hv02,');
    expect(anchorClickSpy).toHaveBeenCalled();

    anchorClickSpy.mockRestore();
  });

  it('displays bilingual EN labels and surfaces API conflict errors cleanly', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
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
        'conflicts with an existing teacher or admin account',
      );
    });
    expect(screen.getByTestId('roster-api-error')).toHaveTextContent(
      '(#2 · teacher_lan)',
    );
  });
});
