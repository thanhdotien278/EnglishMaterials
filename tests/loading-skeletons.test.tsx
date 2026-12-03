import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import CoursesLoading from '@/app/(portal)/courses/loading';
import WritingGuideDetailLoading from '@/app/(portal)/writing/guides/[slug]/loading';

describe('Route loading skeletons (#32)', () => {
  it('renders accessible loading skeleton for /courses', () => {
    render(<CoursesLoading />);
    const container = screen.getByTestId('courses-loading');
    expect(container).toHaveAttribute('role', 'status');
    expect(container).toHaveAttribute('aria-busy', 'true');
  });

  it('renders accessible loading skeleton for /writing/guides/[slug]', () => {
    render(<WritingGuideDetailLoading />);
    const container = screen.getByTestId('writing-guide-detail-loading');
    expect(container).toHaveAttribute('role', 'status');
    expect(container).toHaveAttribute('aria-busy', 'true');
  });
});
