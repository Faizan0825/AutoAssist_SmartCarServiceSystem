import { Request, Response, NextFunction } from 'express';
import { ZodTypeAny } from 'zod';

/** Replaces the body with the checked version; problems go to the error handler. */
export function validate(schema: ZodTypeAny) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) return next(result.error);
    req.body = result.data;
    next();
  };
}

/** Refuses MongoDB operators in the body, for example {"email": {"$ne": null}}. */
export function refuseOperators(req: Request, res: Response, next: NextFunction): void {
  const hasOperator = (value: unknown): boolean =>
    !!value &&
    typeof value === 'object' &&
    !Buffer.isBuffer(value) &&
    Object.entries(value).some(([key, child]) => key.startsWith('$') || hasOperator(child));
  if (hasOperator(req.body)) {
    res.status(400).json({ success: false, message: 'Invalid data' });
    return;
  }
  next();
}
