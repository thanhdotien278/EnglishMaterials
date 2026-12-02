import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '@/components/providers/app-providers';
import { useLanguage } from '@/components/providers/language-provider';
import {
  CLAUSE_ROLE_ORDER,
  CLAUSE_ROLE_STYLES,
  ClauseHighlighter,
} from '@/components/writing/clause-highlighter';
import { WritingGuideReaderClient } from '@/components/writing/writing-guide-reader-client';
import type { AppSession } from '@/lib/auth';
import { getWritingGuideBySlug } from '@/lib/writing/guides-catalog';

const mockGetServerSession = vi.fn<() => Promise<AppSession | null>>();
const mockListEnrollmentsForUser = vi.fn();
const mockListClassesForUser = vi.fn();
const mockRedirect = vi.fn((url: string): never => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});
const mockNotFound = vi.fn((): never => {
  throw new Error('NEXT_NOT_FOUND');
});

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

vi.mock('next/navigation', () => ({
  redirect: (url: string) => mockRedirect(url),
  notFound: () => mockNotFound(),
}));

vi.mock('@/lib/auth', () => ({
  getServerSession: () => mockGetServerSession(),
}));

vi.mock('@/lib/classes/enrollments', () => ({
  listEnrollmentsForUser: (userId: string) =>
    mockListEnrollmentsForUser(userId),
}));

vi.mock('@/lib/classes/queries', () => ({
  listClassesForUser: (viewer: { id: string; role: 'teacher' | 'admin' }) =>
    mockListClassesForUser(viewer),
}));

function makeSession(
  role: 'student' | 'teacher' | 'admin',
  id = `${role}-1`,
): AppSession {
  return {
    user: {
      id,
      name: `${role} User`,
      email: `${role}@example.com`,
      username: `${role}_user`,
      displayUsername: `${role}_user`,
      role,
      studentCode: role === 'student' ? 'HV07' : null,
      preferredLang: 'vi',
      mustChangePassword: false,
    },
  };
}

describe('ClauseHighlighter component', () => {
  it('toggles clause color-coding, displays Light & Dark legend styles, filters roles, and opens bilingual notes', () => {
    const guide = getWritingGuideBySlug('sentences-and-paragraphs')!;
    const model = guide.steps.flatMap((s) => s.models ?? [])[0];

    render(
      <AppProviders>
        <ClauseHighlighter
          title={model.title}
          subtitle={model.subtitleVi}
          prompt={model.promptEn}
          wordCount={model.wordCount}
          segments={model.segments}
        />
      </AppProviders>,
    );

    const container = screen.getByTestId('clause-highlighter');
    expect(container).toHaveAttribute('data-highlight-enabled', 'true');

    const legend = screen.getByTestId('clause-highlighter-legend');
    for (const role of CLAUSE_ROLE_ORDER) {
      expect(
        within(legend).getByTestId(`clause-legend-${role}`),
      ).toBeInTheDocument();
      // Ensure both light and dark Tailwind classes exist for contrast
      expect(CLAUSE_ROLE_STYLES[role].highlight).toContain('dark:');
      expect(CLAUSE_ROLE_STYLES[role].badge).toContain('dark:');
    }

    // Click a highlighted segment to inspect note
    const topicButton = screen.getByTestId('clause-segment-sp1');
    expect(topicButton).toHaveAttribute('data-clause-role', 'topic_sentence');
    fireEvent.click(topicButton);
    const detailPanel = screen.getByTestId('clause-detail-panel');
    expect(detailPanel).toHaveTextContent('Topic Sentence');

    // Filter by complex_clause legend chip -> dims non-matching segments
    fireEvent.click(screen.getByTestId('clause-legend-complex_clause'));
    expect(screen.getByTestId('clause-segment-sp1').className).toContain(
      'opacity-35',
    );
    expect(screen.getByTestId('clause-segment-sp7').className).not.toContain(
      'opacity-35',
    );

    // Toggle clause highlighting off -> plain text without legend or detail panel
    fireEvent.click(screen.getByTestId('clause-highlighter-toggle'));
    expect(container).toHaveAttribute('data-highlight-enabled', 'false');
    expect(
      screen.queryByTestId('clause-highlighter-legend'),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId('clause-detail-panel')).not.toBeInTheDocument();
    expect(screen.queryByTestId('clause-segment-sp1')).not.toBeInTheDocument();
    expect(screen.getByTestId('clause-highlighter-text')).toHaveTextContent(
      'Structured peer review significantly accelerates academic writing improvement',
    );

    // Toggle back on
    fireEvent.click(screen.getByTestId('clause-highlighter-toggle'));
    expect(container).toHaveAttribute('data-highlight-enabled', 'true');
    expect(screen.getByTestId('clause-segment-sp1')).toBeInTheDocument();
  });

  it('resets selected segment & role filter when controlled parent disables highlighting and closes detail panel on Escape', () => {
    const guide = getWritingGuideBySlug('sentences-and-paragraphs')!;
    const model = guide.steps.flatMap((s) => s.models ?? [])[0];

    function ControlledHarness() {
      const [enabled, setEnabled] = useState(true);
      const { setLocale } = useLanguage();
      return (
        <div>
          <button
            type="button"
            data-testid="parent-toggle"
            onClick={() => setEnabled((prev) => !prev)}
          >
            toggle
          </button>
          <button
            type="button"
            data-testid="switch-en"
            onClick={() => setLocale('en')}
          >
            EN
          </button>
          <ClauseHighlighter
            modelId={model.id}
            title={model.title}
            segments={model.segments}
            enabled={enabled}
            onToggle={setEnabled}
          />
        </div>
      );
    }

    render(
      <AppProviders>
        <ControlledHarness />
      </AppProviders>,
    );

    // Select segment and role filter, then close via Escape and check focus returns
    const segBtn = screen.getByTestId('clause-segment-sp1');
    segBtn.focus();
    fireEvent.click(segBtn);
    expect(screen.getByTestId('clause-detail-panel')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('clause-detail-panel')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(segBtn);

    // Re-open segment and activate a role filter, then parent disables and re-enables
    fireEvent.click(segBtn);
    fireEvent.click(screen.getByTestId('clause-legend-complex_clause'));
    expect(screen.getByTestId('clause-detail-panel')).toBeInTheDocument();
    expect(screen.getByTestId('clause-segment-sp1').className).toContain(
      'opacity-35',
    );

    fireEvent.click(screen.getByTestId('parent-toggle'));
    expect(screen.queryByTestId('clause-detail-panel')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('parent-toggle'));
    expect(screen.queryByTestId('clause-detail-panel')).not.toBeInTheDocument();
    expect(screen.getByTestId('clause-segment-sp1').className).not.toContain(
      'opacity-35',
    );

    // Language switch updates legend label to English
    fireEvent.click(screen.getByTestId('switch-en'));
    expect(screen.getByTestId('clause-legend-topic_sentence')).toHaveTextContent(
      /^Topic Sentence$/,
    );
  });
});

describe('/writing/guides Hub & /writing/guides/[slug] Reader Server Components', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockListEnrollmentsForUser.mockResolvedValue([]);
    mockListClassesForUser.mockResolvedValue({ status: 'ok', classes: [] });
  });

  it('WritingGuidesPage displays 5 public guides unlocked and class guide locked for guests, and unlocks for enrolled CK1 students', async () => {
    const { default: WritingGuidesPage } = await import(
      '@/app/(portal)/writing/guides/page'
    );

    mockGetServerSession.mockResolvedValueOnce(null);
    const guestTree = await WritingGuidesPage();
    const { unmount } = render(<AppProviders>{guestTree}</AppProviders>);

    expect(screen.getByTestId('guides-guest-banner')).toBeInTheDocument();
    expect(screen.getByTestId('guide-open-vstep-writing')).toHaveAttribute(
      'href',
      '/writing/guides/vstep-writing',
    );
    expect(
      screen.getByTestId('guide-login-ck1-ch-exam-writing-clinic'),
    ).toHaveAttribute(
      'href',
      '/login?callbackUrl=%2Fwriting%2Fguides%2Fck1-ch-exam-writing-clinic',
    );

    // Search filters down to matching guide
    fireEvent.change(screen.getByTestId('guides-search-input'), {
      target: { value: '8-slot' },
    });
    expect(screen.getByTestId('guides-results-count')).toHaveTextContent('1');
    expect(
      screen.getByTestId('guide-card-sentences-and-paragraphs'),
    ).toBeInTheDocument();
    unmount();

    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    mockListEnrollmentsForUser.mockResolvedValueOnce([
      { courseSlug: 'ck1', classCode: 'CK1-51', status: 'active' },
    ]);
    const studentTree = await WritingGuidesPage();
    render(<AppProviders>{studentTree}</AppProviders>);

    expect(
      screen.queryByTestId('guides-guest-banner'),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId('guide-open-ck1-ch-exam-writing-clinic'),
    ).toHaveAttribute('href', '/writing/guides/ck1-ch-exam-writing-clinic');
  });

  it('WritingGuideDetailPage allows guests on public guides with TOC, 8-slot frame, and global ClauseHighlighter toggle', async () => {
    const { default: WritingGuideDetailPage } = await import(
      '@/app/(portal)/writing/guides/[slug]/page'
    );

    mockGetServerSession.mockResolvedValueOnce(null);
    const tree = await WritingGuideDetailPage({
      params: Promise.resolve({ slug: 'sentences-and-paragraphs' }),
    });
    render(<AppProviders>{tree}</AppProviders>);

    expect(screen.getByTestId('writing-guide-reader')).toBeInTheDocument();
    expect(screen.getByTestId('guide-toc')).toBeInTheDocument();
    expect(
      screen.getByTestId('guide-frame-eight-slot-paragraph-grid'),
    ).toBeInTheDocument();

    // Global toggle turns off highlighting in nested ClauseHighlighter
    const globalToggle = screen.getByTestId('guide-global-highlight-toggle');
    expect(screen.getByTestId('clause-highlighter')).toHaveAttribute(
      'data-highlight-enabled',
      'true',
    );
    fireEvent.click(globalToggle);
    expect(screen.getByTestId('clause-highlighter')).toHaveAttribute(
      'data-highlight-enabled',
      'false',
    );
  });

  it('WritingGuideDetailPage redirects guests on class-gated guide, blocks unenrolled students, allows enrolled CK1 students, and calls notFound for invalid slugs', async () => {
    const { default: WritingGuideDetailPage } = await import(
      '@/app/(portal)/writing/guides/[slug]/page'
    );

    // Guest -> redirect to login
    mockGetServerSession.mockResolvedValueOnce(null);
    await expect(
      WritingGuideDetailPage({
        params: Promise.resolve({ slug: 'ck1-ch-exam-writing-clinic' }),
      }),
    ).rejects.toThrow(
      'NEXT_REDIRECT:/login?callbackUrl=%2Fwriting%2Fguides%2Fck1-ch-exam-writing-clinic',
    );

    // Unenrolled student -> locked view, no model content leaked
    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    mockListEnrollmentsForUser.mockResolvedValueOnce([
      { courseSlug: 'life-pre', classCode: 'DH58A', status: 'active' },
    ]);
    const lockedTree = await WritingGuideDetailPage({
      params: Promise.resolve({ slug: 'ck1-ch-exam-writing-clinic' }),
    });
    const { unmount } = render(<AppProviders>{lockedTree}</AppProviders>);
    expect(
      screen.getByTestId('writing-guide-access-denied'),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId('writing-guide-reader'),
    ).not.toBeInTheDocument();
    unmount();

    // Enrolled CK1 student -> full reader
    mockGetServerSession.mockResolvedValueOnce(makeSession('student'));
    mockListEnrollmentsForUser.mockResolvedValueOnce([
      { courseSlug: 'ck1', classCode: 'CK1-51', status: 'active' },
    ]);
    const unlockedTree = await WritingGuideDetailPage({
      params: Promise.resolve({ slug: 'ck1-ch-exam-writing-clinic' }),
    });
    render(<AppProviders>{unlockedTree}</AppProviders>);
    expect(screen.getByTestId('writing-guide-reader')).toBeInTheDocument();
    expect(
      screen.getByTestId('guide-frame-clinic-revision-checklist'),
    ).toBeInTheDocument();

    // Invalid slug -> notFound
    await expect(
      WritingGuideDetailPage({
        params: Promise.resolve({ slug: 'does-not-exist' }),
      }),
    ).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('handles teacher/admin access, independent model toggles on nine-paragraph-types, category/empty filters, and TOC reset across guide changes', async () => {
    const { default: WritingGuidesPage } = await import(
      '@/app/(portal)/writing/guides/page'
    );
    const { default: WritingGuideDetailPage } = await import(
      '@/app/(portal)/writing/guides/[slug]/page'
    );

    // Unassigned teacher on hub sees teacher-classes CTA (not profile join-class CTA)
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    mockListClassesForUser.mockResolvedValueOnce({ status: 'ok', classes: [] });
    const teacherHubTree = await WritingGuidesPage();
    const { unmount: unmountHub } = render(
      <AppProviders>{teacherHubTree}</AppProviders>,
    );
    expect(
      screen.getByTestId('guide-teacher-classes-ck1-ch-exam-writing-clinic'),
    ).toHaveAttribute('href', '/teacher/classes');

    // Category filter + empty state + clear filters
    fireEvent.click(screen.getByTestId('guides-category-essay'));
    expect(screen.getByTestId('guides-results-count')).toHaveTextContent('1');
    fireEvent.change(screen.getByTestId('guides-search-input'), {
      target: { value: 'zzzz-no-match' },
    });
    expect(screen.getByTestId('guides-results-count')).toHaveTextContent('0');
    fireEvent.click(screen.getByTestId('guides-clear-filters'));
    expect(screen.getByTestId('guides-results-count')).toHaveTextContent('6');
    unmountHub();

    // Unassigned teacher on class-gated guide sees teacher-specific locked CTA
    mockGetServerSession.mockResolvedValueOnce(makeSession('teacher'));
    mockListClassesForUser.mockResolvedValueOnce({ status: 'ok', classes: [] });
    const teacherLockedTree = await WritingGuideDetailPage({
      params: Promise.resolve({ slug: 'ck1-ch-exam-writing-clinic' }),
    });
    const { unmount: unmountLocked } = render(
      <AppProviders>{teacherLockedTree}</AppProviders>,
    );
    expect(screen.getByTestId('writing-guide-locked-action')).toHaveAttribute(
      'href',
      '/teacher/classes',
    );
    unmountLocked();

    // Admin accesses class-gated guide directly
    mockGetServerSession.mockResolvedValueOnce(makeSession('admin'));
    const adminTree = await WritingGuideDetailPage({
      params: Promise.resolve({ slug: 'ck1-ch-exam-writing-clinic' }),
    });
    const { unmount: unmountAdmin } = render(
      <AppProviders>{adminTree}</AppProviders>,
    );
    expect(screen.getByTestId('writing-guide-reader')).toBeInTheDocument();
    unmountAdmin();

    // Multi-model guide: toggling one model locally does not disable the other, global toggle syncs both
    mockGetServerSession.mockResolvedValueOnce(null);
    const nineTypesTree = await WritingGuideDetailPage({
      params: Promise.resolve({ slug: 'nine-paragraph-types' }),
    });
    const { unmount: unmountNine } = render(
      <AppProviders>{nineTypesTree}</AppProviders>,
    );
    const highlighters = screen.getAllByTestId('clause-highlighter');
    expect(highlighters).toHaveLength(2);
    fireEvent.click(
      within(highlighters[0]).getByTestId('clause-highlighter-toggle'),
    );
    expect(highlighters[0]).toHaveAttribute('data-highlight-enabled', 'false');
    expect(highlighters[1]).toHaveAttribute('data-highlight-enabled', 'true');

    fireEvent.click(screen.getByTestId('guide-global-highlight-toggle'));
    expect(highlighters[0]).toHaveAttribute('data-highlight-enabled', 'false');
    expect(highlighters[1]).toHaveAttribute('data-highlight-enabled', 'false');
    unmountNine();

    // Keyed WritingGuideReaderClient resets activeStepId when switching guides
    const vstepGuide = getWritingGuideBySlug('vstep-writing')!;
    const essayGuide = getWritingGuideBySlug('essays-step-by-step')!;
    const { rerender } = render(
      <AppProviders>
        <WritingGuideReaderClient
          key={vstepGuide.slug}
          guide={vstepGuide}
          prevGuide={null}
          nextGuide={{ slug: essayGuide.slug, title: essayGuide.title }}
        />
      </AppProviders>,
    );
    expect(
      screen.getByTestId('guide-toc-step-vstep-overview'),
    ).toHaveAttribute('aria-current', 'step');
    rerender(
      <AppProviders>
        <WritingGuideReaderClient
          key={essayGuide.slug}
          guide={essayGuide}
          prevGuide={{ slug: vstepGuide.slug, title: vstepGuide.title }}
          nextGuide={null}
        />
      </AppProviders>,
    );
    expect(
      screen.getByTestId('guide-toc-step-essay-4-step-process'),
    ).toHaveAttribute('aria-current', 'step');
  });
});
