import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { toast } from 'sonner';
import { describe, expect, it } from 'vitest';
import { AppProviders } from '@/components/providers/app-providers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';

describe('shadcn/ui base components', () => {
  it('renders Button, Badge, Input, Label, and Skeleton with shadcn data-slot and asChild support', () => {
    render(
      <div>
        <Button variant="gold" data-testid="btn-default">
          Save
        </Button>
        <Button asChild variant="outline" data-testid="btn-link">
          <a href="/courses">Courses</a>
        </Button>
        <Badge variant="success" data-testid="badge-success">
          Done
        </Badge>
        <Badge asChild variant="gold" data-testid="badge-link">
          <a href="/writing/guides">Guide</a>
        </Badge>
        <Label htmlFor="email-input" data-testid="field-label">
          Email
        </Label>
        <Input id="email-input" placeholder="name@example.com" />
        <Skeleton className="h-4 w-20" data-testid="skeleton-box" />
      </div>,
    );

    const btn = screen.getByTestId('btn-default');
    expect(btn).toHaveAttribute('data-slot', 'button');
    expect(btn).toHaveAttribute('type', 'button');
    expect(btn.className).toContain('bg-accent-gold-bg');

    const linkBtn = screen.getByTestId('btn-link');
    expect(linkBtn.tagName).toBe('A');
    expect(linkBtn).toHaveAttribute('data-slot', 'button');
    expect(linkBtn).not.toHaveAttribute('type');

    const badge = screen.getByTestId('badge-success');
    expect(badge).toHaveAttribute('data-slot', 'badge');
    expect(badge.className).toContain('bg-success-bg');

    const badgeLink = screen.getByTestId('badge-link');
    expect(badgeLink.tagName).toBe('A');
    expect(badgeLink).toHaveAttribute('data-slot', 'badge');

    const label = screen.getByTestId('field-label');
    expect(label).toHaveAttribute('data-slot', 'label');
    expect(label).toHaveAttribute('for', 'email-input');

    const input = screen.getByPlaceholderText('name@example.com');
    expect(input).toHaveAttribute('data-slot', 'input');
    expect(input).toHaveAttribute('type', 'text');

    const skeleton = screen.getByTestId('skeleton-box');
    expect(skeleton).toHaveAttribute('data-slot', 'skeleton');
    expect(skeleton).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('Sonner Toaster inside AppProviders', () => {
  it('renders success and error toasts with print:hidden and dismisses via localized close button', async () => {
    render(
      <AppProviders>
        <div>
          <button
            type="button"
            onClick={() =>
              toast.success('Lưu thành công', {
                id: 'unit-toast',
                testId: 'unit-toast',
              })
            }
          >
            Trigger Success
          </button>
          <button
            type="button"
            onClick={() =>
              toast.error('Có lỗi xảy ra', {
                id: 'unit-toast-err',
                testId: 'unit-toast-err',
                duration: Infinity,
              })
            }
          >
            Trigger Error
          </button>
        </div>
      </AppProviders>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Trigger Success' }));
    await waitFor(() => {
      expect(screen.getByTestId('unit-toast')).toHaveTextContent(
        'Lưu thành công',
      );
    });
    expect(screen.getByTestId('unit-toast')).toHaveClass('print:hidden');
    expect(screen.getByTestId('unit-toast')).toHaveAttribute(
      'data-rich-colors',
      'true',
    );
    expect(screen.getByTestId('unit-toast')).toHaveAttribute(
      'data-type',
      'success',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Trigger Error' }));
    await waitFor(() => {
      expect(screen.getByTestId('unit-toast-err')).toHaveTextContent(
        'Có lỗi xảy ra',
      );
    });
    expect(screen.getByTestId('unit-toast-err')).toHaveAttribute(
      'data-rich-colors',
      'true',
    );
    expect(screen.getByTestId('unit-toast-err')).toHaveAttribute(
      'data-type',
      'error',
    );

    const closeButtons = screen.getAllByRole('button', {
      name: 'Đóng thông báo',
    });
    fireEvent.click(closeButtons[0]);
    await waitFor(() => {
      expect(screen.queryByTestId('unit-toast-err')).not.toBeInTheDocument();
    });
  });
});
