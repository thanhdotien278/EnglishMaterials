import Image from 'next/image';
import { cn } from '@/lib/utils';

/*
 * BrandLogo — render nguyên file logo đã chốt từ LH_UI_Kit (không crop, không đổi tỉ lệ).
 * Nguồn: public/brand/logo.png (2172×724, có alpha).
 * Slogan "Learn with clarity · Write with confidence" nằm trong file ảnh gốc.
 */

interface BrandLogoProps {
  /** Cỡ hiển thị. `sm` cho sidebar, `md` cho auth header, `lg` cho hero. */
  size?: 'sm' | 'md' | 'lg';
  /** Ưu tiên preload (LCP) khi đặt ở màn hình đầu tiên. */
  priority?: boolean;
  className?: string;
}

const SIZE_CLASS: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'h-8 sm:h-9 w-auto max-w-full object-contain',
  md: 'h-10 sm:h-12 w-auto max-w-full object-contain',
  lg: 'h-14 sm:h-20 w-auto max-w-full object-contain',
};

const SIZES_ATTR: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: '120px',
  md: '160px',
  lg: '240px',
};

export function BrandLogo({
  size = 'md',
  priority = false,
  className,
}: BrandLogoProps) {
  return (
    <Image
      src="/brand/logo.png"
      alt="levienlanhuong.com — Learn with clarity · Write with confidence"
      width={2172}
      height={724}
      sizes={SIZES_ATTR[size]}
      preload={priority}
      className={cn(SIZE_CLASS[size], 'select-none', className)}
    />
  );
}
