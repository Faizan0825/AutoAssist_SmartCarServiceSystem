import { Response } from 'express';

export interface ApiResponseData<T = any> {
  success: boolean;
  message: string;
  data?: T;
  errors?: any;
}

export class ApiResponse {
  static success<T>(res: Response, message: string, data?: T, statusCode = 200): Response {
    const payload: ApiResponseData<T> = {
      success: true,
      message,
      data,
    };
    return res.status(statusCode).json(payload);
  }

  static error(res: Response, message: string, statusCode = 500, errors?: any): Response {
    const payload: ApiResponseData = {
      success: false,
      message,
      errors,
    };
    return res.status(statusCode).json(payload);
  }
}
