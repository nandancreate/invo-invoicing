import type { ReactNode } from 'react';

export function AuthHeading({
  title,
  description,
}: {
  title: string;
  description?: ReactNode;
}) {
  return (
    <div>
      <h1 className="text-[22px] font-semibold leading-[1.2] tracking-[-0.03em] text-ink sm:text-[24px]">
        {title}
      </h1>
      {description && (
        <p className="mt-2 text-[13px] leading-5 text-muted">{description}</p>
      )}
    </div>
  );
}

export function FormBanner({
  message,
  tone = 'error',
}: {
  message: string;
  tone?: 'error' | 'success';
}) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={
        tone === 'error'
          ? 'rounded-lg border border-overdue-border bg-overdue-soft px-3.5 py-2.5 text-[12px] leading-4 text-overdue'
          : 'rounded-lg border border-paid-border bg-paid-soft px-3.5 py-2.5 text-[12px] leading-4 text-paid'
      }
    >
      {message}
    </div>
  );
}
