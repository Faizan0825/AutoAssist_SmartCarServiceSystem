import { NextFunction, Request, Response } from 'express';

/** An error whose message is meant for the person using the app. */
export class HttpError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public details?: unknown
  ) {
    super(message);
  }
}

/** Passes errors of an async route to the error handler. */
export const route =
  <T extends Request>(fn: (req: T, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction): void => {
    fn(req as T, res).catch(next);
  };
