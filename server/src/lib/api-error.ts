export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;

  constructor(
    status: number,
    message: string,
    codeOrDetails?: string | unknown,
    details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    if (typeof codeOrDetails === 'string') {
      this.code = codeOrDetails;
      if (details !== undefined) this.details = details;
    } else if (codeOrDetails !== undefined) {
      this.details = codeOrDetails;
    }
  }
}

export function notFound(message = 'Resource not found'): never {
  throw new ApiError(404, message);
}
