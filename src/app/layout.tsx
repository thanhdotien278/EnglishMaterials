import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AppProviders } from '@/components/providers/app-providers';
import './globals.css';

export const metadata: Metadata = {
  title: 'LEVIENLANHUONG.COM — Cổng học tập Tiếng Anh',
  description:
    'Nền tảng học tập Tiếng Anh thống nhất với giao diện song ngữ Việt–Anh và chế độ Sáng/Tối học thuật.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
