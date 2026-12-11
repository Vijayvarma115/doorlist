import type { ErrorRequestHandler } from 'express';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
export const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ApiError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  // A concurrent organiser can commit the same code between validation and the write.
  if (error.errcode === 2067 && String(error.message).includes('events.code')) {
    res.status(409).json({ error: 'This event code is already in use.' });
    return;
  }
  if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large') {
    res.status(error.status).json({ error: 'Send a valid JSON object within 32 KB.' });
    return;
  }
  console.error(error);
  res.status(500).json({ error: 'An unexpected error occurred.' });
};
