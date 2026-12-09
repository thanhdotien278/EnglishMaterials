import Image from 'next/image';
import { cn } from '@/lib/utils';

/*
 * BrandLockup — cách thể hiện logo JH trên nền tím đậm (Skin V3 cô Hương):
 *
 *        (quầng sáng tím)
 *           biểu tượng JH
 *       LEVIENLANHUONG.COM      ← chữ hoa giãn cách, lavender nhạt (`stack`)
 *      ─────── ✦ ───────         ← vạch vàng + sao 4 cánh
 *
 * Nguồn biểu tượng: public/brand/logo-mark.png (800×620, nền trong suốt).
 */

export const LOGO_MARK = {
  src: '/brand/logo-mark.png',
  width: 800,
  height: 620,
} as const;

/** Vàng lấy theo ngôi sao + vòng nhẫn trên logo. */
const GOLD = '#f3c04f';
const GOLD_DEEP = '#d99a2b';

/** Viền sáng trắng + toả lavender quanh logo. */
const MARK_GLOW =
  'drop-shadow(0 0 2px rgba(255, 255, 255, 0.85)) drop-shadow(0 0 10px rgba(255, 236, 255, 0.7)) drop-shadow(0 0 26px rgba(214, 170, 250, 0.6))';

/** Bản nhỏ cho thanh mobile / collapsed: viền sáng mảnh. */
const MARK_GLOW_SM =
  'drop-shadow(0 0 1.5px rgba(255, 255, 255, 0.8)) drop-shadow(0 0 8px rgba(240, 210, 255, 0.55))';

interface BrandLockupProps {
  variant?: 'stack' | 'inline';
  /** Chiều rộng biểu tượng (px) cho `stack`. */
  markWidth?: number;
  /** Hiện vạch sao vàng bên dưới (`stack`). */
  divider?: boolean;
  /** Hiện dòng tên miền LEVIENLANHUONG.COM (`stack`). */
  showDomain?: boolean;
  /** Đánh dấu ẩn khỏi screen reader khi đặt cạnh text thương hiệu của link cha. */
  decorative?: boolean;
  priority?: boolean;
  className?: string;
  imgClassName?: string;
}

export function BrandLockup({
  variant = 'stack',
  markWidth = 156,
  divider = true,
  showDomain = true,
  decorative = false,
  priority = false,
  className,
  imgClassName,
}: BrandLockupProps) {
  const imageLoadProps = priority
    ? { preload: true as const }
    : { loading: 'eager' as const };

  if (variant === 'inline') {
    return (
      <span className={cn('relative inline-flex items-center', className)}>
        <Image
          src={LOGO_MARK.src}
          alt=""
          width={LOGO_MARK.width}
          height={LOGO_MARK.height}
          sizes="64px"
          {...imageLoadProps}
          className={cn(
            'relative h-9 w-auto select-none sm:h-10',
            imgClassName,
          )}
          style={{ filter: MARK_GLOW_SM }}
        />
        {!decorative && <span className="sr-only">levienlanhuong.com</span>}
      </span>
    );
  }

  const markHeight = Math.round(
    (markWidth * LOGO_MARK.height) / LOGO_MARK.width,
  );

  return (
    <span
      className={cn(
        'relative flex flex-col items-center text-center',
        className,
      )}
    >
      {/* Quầng sáng lớn sau biểu tượng: lõi gần trắng → lavender → tan vào nền */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
        style={{
          width: markWidth * 2.2,
          height: markHeight * 2.05,
          marginTop: divider ? -26 : -12,
          background:
            'radial-gradient(ellipse, rgba(255, 248, 255, 0.95) 0%, rgba(238, 210, 255, 0.78) 16%, rgba(200, 146, 244, 0.45) 36%, rgba(150, 92, 212, 0.16) 56%, transparent 74%)',
          filter: 'blur(6px)',
        }}
      />
      <Image
        src={LOGO_MARK.src}
        alt="Biểu tượng thương hiệu levienlanhuong.com"
        width={LOGO_MARK.width}
        height={LOGO_MARK.height}
        sizes={`${markWidth}px`}
        {...imageLoadProps}
        className={cn('relative select-none', imgClassName)}
        style={{ width: markWidth, height: markHeight, filter: MARK_GLOW }}
      />
      {showDomain && (
        <span
          className="relative mt-2.5 text-[11.5px] font-medium tracking-[0.22em] text-[#f3e4ff]"
          style={{ textShadow: '0 0 10px rgba(214, 170, 250, 0.7)' }}
        >
          LEVIENLANHUONG.COM
        </span>
      )}
      {divider && <GoldDivider />}
    </span>
  );
}

/** Vạch vàng mảnh + sao 4 cánh ở giữa (giống tia sáng trên ngòi bút). */
function GoldDivider() {
  return (
    <span
      aria-hidden="true"
      className="relative mt-2 flex items-center gap-2.5"
    >
      <span
        className="h-px w-[76px]"
        style={{
          background: `linear-gradient(90deg, transparent, ${GOLD_DEEP} 45%, ${GOLD})`,
        }}
      />
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        style={{ filter: `drop-shadow(0 0 6px ${GOLD}aa)` }}
      >
        <path
          d="M12 1Q13.4 10.6 23 12Q13.4 13.4 12 23Q10.6 13.4 1 12Q10.6 10.6 12 1Z"
          fill={GOLD}
        />
      </svg>
      <span
        className="h-px w-[76px]"
        style={{
          background: `linear-gradient(270deg, transparent, ${GOLD_DEEP} 45%, ${GOLD})`,
        }}
      />
    </span>
  );
}
