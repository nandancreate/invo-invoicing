import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from '@/lib/api';

/**
 * Maps server field errors (Zod issue paths) onto react-hook-form fields.
 * Returns a message for a form-level banner if nothing matched.
 */
export function applyServerErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
): string {
  if (!(error instanceof ApiError)) {
    return 'Something went wrong. Please try again.';
  }

  let matched = false;
  if (Array.isArray(error.details)) {
    for (const detail of error.details) {
      if (!detail.path) continue;
      const path = detail.path.split('.')[0];
      if (!path) continue;
      setError(path as Path<T>, { type: 'server', message: detail.message });
      matched = true;
    }
  }

  return matched ? '' : error.message;
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return 'Something went wrong. Please try again.';
}
