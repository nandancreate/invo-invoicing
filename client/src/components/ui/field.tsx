'use client';

import { ChevronDown } from 'lucide-react';
import {
  Children,
  cloneElement,
  forwardRef,
  isValidElement,
  useId,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { cn } from '@/lib/cn';

type ControlProps = {
  id?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
};

const controlBase =
  'w-full rounded-md border border-line bg-paper text-[13px] text-ink shadow-[var(--shadow-card)] transition-[border-color,box-shadow] duration-[160ms] ease-[var(--ease-out)] hover:border-line-strong focus:border-primary focus:ring-2 focus:ring-primary/15 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40 disabled:cursor-not-allowed disabled:bg-surface disabled:opacity-60 disabled:hover:border-line aria-[invalid=true]:border-danger aria-[invalid=true]:ring-danger/15';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return (
      <input
        ref={ref}
        className={cn(controlBase, 'h-9 px-3 placeholder:text-subtle', className)}
        {...props}
      />
    );
  },
);

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...props }, ref) {
    return (
      <textarea
        ref={ref}
        className={cn(controlBase, 'min-h-20 resize-y px-3 py-2 leading-5 placeholder:text-subtle', className)}
        {...props}
      />
    );
  },
);

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, children, ...props }, ref) {
    return (
      <div className="relative">
        <select
          ref={ref}
          className={cn(controlBase, 'h-9 appearance-none pl-3 pr-8', className)}
          {...props}
        >
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
      </div>
    );
  },
);

export function Field({
  label,
  hint,
  error,
  required,
  className,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const generatedId = useId();
  const child = Children.only(children);
  const describedBy = error ? `${generatedId}-error` : hint ? `${generatedId}-hint` : undefined;

  const control = isValidElement(child)
    ? cloneElement(child as ReactElement<ControlProps>, {
        id: (child.props as ControlProps).id ?? generatedId,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': describedBy,
      })
    : child;

  return (
    <div className={cn('grid gap-1.5', className)}>
      <label htmlFor={generatedId} className="flex items-center gap-1 text-[11.5px] font-medium text-ink">
        {label}
        {required && <span className="text-danger">*</span>}
      </label>
      {control}
      {error ? (
        <p id={`${generatedId}-error`} className="text-[11px] text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${generatedId}-hint`} className="text-[11px] text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
