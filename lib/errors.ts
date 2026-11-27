/** Shared error shape: an English cause and the next step (Requirement 22.5). */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export interface ErrorBody {
  error: { code: string; message: string } & Record<string, unknown>;
}

export function errorBody(e: AppError): ErrorBody {
  return { error: { code: e.code, message: e.message, ...e.extra } };
}

export const NOT_FOUND = () => new AppError(404, "not_found", "We could not find this letter. Check that you copied the whole link.");
