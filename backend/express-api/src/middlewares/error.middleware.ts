import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { ENV } from '../config/environment.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpError } from '../utils/httpError.js';
import { logger } from '../utils/logger.js';

const readableZod = (error: ZodError) => {
  const issue = error.issues[0];
  const field = issue.path.join('.');
  // Messages written for people start with a capital letter and are complete on their own
  return issue.code === 'custom' || !field || /^(Please|Enter|Choose|You)/.test(issue.message)
    ? issue.message
    : `${field}: ${issue.message}`;
};

export function errorHandler(err: any, req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof HttpError) {
    ApiResponse.error(res, err.message, err.statusCode, err.details);
  } else if (err instanceof ZodError) {
    ApiResponse.error(res, readableZod(err), 400, err.issues);
  } else if (err instanceof mongoose.Error.CastError) {
    ApiResponse.error(res, 'Not found', 404);
  } else if (err instanceof mongoose.Error.ValidationError) {
    ApiResponse.error(res, Object.values(err.errors)[0]?.message || 'Invalid data', 400);
  } else if (err.code === 11000) {
    ApiResponse.error(res, 'This already exists', 409);
  } else if (err.type === 'entity.too.large') {
    ApiResponse.error(res, 'The file is too large', 413);
  } else if (err.type === 'entity.parse.failed') {
    ApiResponse.error(res, 'The request could not be read', 400);
  } else {
    logger.error(`Error on ${req.method} ${req.path}:`, err);
    const message = ENV.NODE_ENV === 'production' ? 'Something went wrong. Please try again.' : err.message;
    ApiResponse.error(res, message || 'Something went wrong', 500);
  }
}
