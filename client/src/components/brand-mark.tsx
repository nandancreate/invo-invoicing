import { cn } from '@/lib/cn';

export type BrandMarkProps = {
  size?: number;
  className?: string;
  title?: string;
  showWordmark?: boolean;
  subtitle?: string;
  forceLight?: boolean;
};

export function BrandMark({
  size = 28,
  className,
  title = 'Invo',
  showWordmark = false,
  subtitle,
  forceLight = false,
}: BrandMarkProps) {
  const bg = forceLight ? '#FFFFFF' : 'var(--paper, #FFFFFF)';
  const stroke = forceLight ? '#141413' : 'var(--ink, #141413)';
  const primaryFill = forceLight ? '#141413' : 'var(--ink, #141413)';
  const accentFill = forceLight ? '#2B6B4F' : 'var(--accent, #2B6B4F)';

  const svg = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      role={showWordmark ? undefined : 'img'}
      aria-label={showWordmark ? undefined : title}
      aria-hidden={showWordmark ? true : undefined}
      className={cn('shrink-0', !showWordmark && className)}
    >
      <rect
        x="0.8"
        y="0.8"
        width="30.4"
        height="30.4"
        rx="6.5"
        fill={bg}
        stroke={stroke}
        strokeWidth="1.6"
      />
      <path d="M10 24.5L15.4 7.5H20L14.6 24.5H10Z" fill={primaryFill} />
      <path d="M18 24.5L21 15H24.6L21.6 24.5H18Z" fill={accentFill} />
    </svg>
  );

  if (!showWordmark) {
    return svg;
  }

  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      {svg}
      <span className="flex flex-col">
        <span
          className={cn(
            'text-[14px] font-semibold tracking-[-0.03em] leading-none',
            forceLight ? 'text-[#141413]' : 'text-[var(--ink)]',
          )}
        >
          Invo
        </span>
        {subtitle ? (
          <span
            className={cn(
              'mt-1 font-mono text-[9.5px] uppercase tracking-[0.09em] leading-none',
              forceLight ? 'text-[#8C8981]' : 'text-[var(--ink-faint)]',
            )}
          >
            {subtitle}
          </span>
        ) : null}
      </span>
    </span>
  );
}

export default BrandMark;
