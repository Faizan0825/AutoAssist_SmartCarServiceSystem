import { Request, Response } from 'express';
import { AuthService } from '../services/auth.service.js';
import { ApiResponse } from '../utils/apiResponse.js';

export class AuthController {
  static async register(req: Request, res: Response) {
    try {
      const result = await AuthService.register(req.body);
      return ApiResponse.success(res, 'User registered successfully', result, 201);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }

  static async login(req: Request, res: Response) {
    try {
      const result = await AuthService.login(req.body);
      return ApiResponse.success(res, 'Login successful', result);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 401);
    }
  }

  static async getProfile(req: any, res: Response) {
    return ApiResponse.success(res, 'Current authenticated profile', req.user);
  }
}
