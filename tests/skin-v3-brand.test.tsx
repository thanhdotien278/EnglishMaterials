import fs from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { BrandLockup } from '@/components/brand/brand-lockup';
import { BrandLogo } from '@/components/brand/brand-logo';
import { AppProviders } from '@/components/providers/app-providers';
import { AppShell } from '@/components/shell/app-shell';

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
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

const REQUIRED_BRAND_ASSETS = [
  'public/brand/README.txt',
  'public/brand/logo.png',
  'public/brand/logo-mark.png',
  'public/brand/ui-kit/halo-transparent.png',
  'public/brand/ui-kit/logo-halo.svg',
  'public/brand/ui-kit/purple-gradient.svg',
  'public/brand/ui-kit/purple-silk.png',
  'public/brand/ui-kit/sidebar-silk.webp',
  'public/brand/ui-kit/silk-band.webp',
  'public/brand/ui-kit/sparkle-divider.svg',
  'public/fonts/be-vietnam-pro/BeVietnamPro-Regular.ttf',
  'public/fonts/be-vietnam-pro/BeVietnamPro-Medium.ttf',
  'public/fonts/be-vietnam-pro/BeVietnamPro-SemiBold.ttf',
  'public/fonts/be-vietnam-pro/BeVietnamPro-Bold.ttf',
] as const;

describe('LH_UI_Kit assets & Skin V3 brand integration', () => {
  it('contains all 14 LH_UI_Kit brand and Be Vietnam Pro font assets on disk', () => {
    for (const relPath of REQUIRED_BRAND_ASSETS) {
      const fullPath = path.join(process.cwd(), relPath);
      expect(fs.existsSync(fullPath), `Missing asset: ${relPath}`).toBe(true);
      expect(fs.statSync(fullPath).size).toBeGreaterThan(0);
    }
  });

  it('renders BrandLogo and BrandLockup (stack & inline) cleanly', () => {
    const { rerender } = render(<BrandLogo size="md" />);
    const fullLogo = screen.getByAltText(/levienlanhuong\.com/i);
    expect(fullLogo).toHaveAttribute(
      'src',
      expect.stringContaining('logo.png'),
    );

    rerender(<BrandLockup markWidth={142} />);
    expect(screen.getByText('LEVIENLANHUONG.COM')).toBeInTheDocument();
    expect(
      screen.getByAltText('Biểu tượng thương hiệu levienlanhuong.com'),
    ).toHaveAttribute('src', expect.stringContaining('logo-mark.png'));

    rerender(<BrandLockup variant="inline" />);
    expect(screen.getByText('levienlanhuong.com')).toBeInTheDocument();
  });

  it('wraps AppShell in V3 silk classes and renders BrandLockup in sidebar', () => {
    const { container } = render(
      <AppProviders>
        <AppShell role="student">
          <div>Nội dung kiểm thử V3</div>
        </AppShell>
      </AppProviders>,
    );

    expect(container.querySelector('.v3-shell')).toBeInTheDocument();
    expect(container.querySelector('.v3-sidebar')).toBeInTheDocument();
    expect(container.querySelector('.v3-main')).toBeInTheDocument();
    expect(container.querySelectorAll('.v3-nav-item').length).toBeGreaterThan(
      0,
    );
    expect(screen.getByText('LEVIENLANHUONG.COM')).toBeInTheDocument();
  });

  it('ships valid Next.js app favicon, icon, and apple-icon assets', () => {
    const faviconPath = path.join(process.cwd(), 'src/app/favicon.ico');
    const iconPath = path.join(process.cwd(), 'src/app/icon.png');
    const appleIconPath = path.join(process.cwd(), 'src/app/apple-icon.png');

    const faviconBuf = fs.readFileSync(faviconPath);
    expect(faviconBuf.length).toBeGreaterThan(0);
    expect(faviconBuf.subarray(0, 4)).toEqual(Buffer.from([0, 0, 1, 0]));

    const pngMagic = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

    const iconBuf = fs.readFileSync(iconPath);
    expect(iconBuf.subarray(0, 8)).toEqual(pngMagic);
    expect(iconBuf.readUInt32BE(16)).toBe(256);
    expect(iconBuf.readUInt32BE(20)).toBe(256);

    const appleIconBuf = fs.readFileSync(appleIconPath);
    expect(appleIconBuf.subarray(0, 8)).toEqual(pngMagic);
    expect(appleIconBuf.readUInt32BE(16)).toBe(180);
    expect(appleIconBuf.readUInt32BE(20)).toBe(180);
  });
});
