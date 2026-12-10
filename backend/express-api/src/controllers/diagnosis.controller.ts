import { Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { DiagnosisRuleModel } from '../models/diagnosisRule.model.js';
import { DiagnosisSessionModel } from '../models/diagnosisSession.model.js';
import { VehicleModel } from '../models/vehicle.model.js';
import { highestSeverity, matchRules } from '../services/diagnosis.service.js';
import { objectId } from '../services/profile.service.js';
import { HttpError } from '../utils/httpError.js';

export const runDiagnosisSchema = z.object({
  vehicleId: z.preprocess((value) => value || undefined, objectId.optional()),
  symptoms: z.array(z.string().trim().max(300)).max(20).default([]),
  description: z.string().trim().max(2000).optional(),
});

export class DiagnosisController {
  static async getRules(req: AuthenticatedRequest, res: Response) {
    try {
      const { category, page = '1', limit = '20' } = req.query as Record<string, string>;
      const filter: any = { isActive: true };
      if (category) filter.serviceCategory = category;

      const skip = (parseInt(page) - 1) * parseInt(limit);
      const rules = await DiagnosisRuleModel.find(filter)
        .skip(skip)
        .limit(parseInt(limit))
        .sort({ createdAt: -1 });
      const total = await DiagnosisRuleModel.countDocuments(filter);
      return ApiResponse.success(res, 'Diagnosis rules', { rules, total, page: parseInt(page) });
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async runDiagnosis(req: AuthenticatedRequest, res: Response) {
    const { vehicleId, symptoms, description } = req.body as z.infer<typeof runDiagnosisSchema>;
    const texts = [...symptoms, description || ''].filter(Boolean);
    if (!texts.length) throw new HttpError(400, 'Choose a symptom or describe the problem');
    if (vehicleId && !(await VehicleModel.exists({ _id: vehicleId, userId: req.user!.id }))) {
      throw new HttpError(400, 'This car is not in your garage');
    }

    const scored = matchRules(await DiagnosisRuleModel.find({ isActive: true }), texts);
    if (!scored.length) {
      return ApiResponse.success(res, 'No matching diagnosis rules found', { matched: false, session: null, results: [] });
    }

    const top = scored[0].rule;
    const possibleCauses = [...new Set(scored.flatMap((r) => r.rule.possibleCauses))];
    const severity = highestSeverity(scored.map((r) => r.rule.severity));
    const session = await DiagnosisSessionModel.create({
      customerId: req.user!.id,
      vehicleId,
      symptoms: texts,
      matchedRules: scored.map((r) => r.rule._id),
      possibleCauses,
      severity,
      recommendedAction: top.recommendedAction,
      serviceCategory: top.serviceCategory,
    });

    return ApiResponse.success(res, 'Diagnosis complete', {
      matched: true,
      sessionId: session._id,
      severity,
      urgent: severity === 'CRITICAL' || severity === 'HIGH',
      possibleCauses,
      recommendedAction: top.recommendedAction,
      serviceCategory: top.serviceCategory,
      results: scored.map((r) => ({ rule: r.rule, matchCount: r.matches })),
    });
  }

  static async getDiagnosisHistory(req: AuthenticatedRequest, res: Response) {
    try {
      const history = await DiagnosisSessionModel.find({
        customerId: new mongoose.Types.ObjectId(req.user!.id),
      })
        .populate('vehicleId', 'make model year licensePlate')
        .populate('matchedRules', 'question serviceCategory severity')
        .sort({ createdAt: -1 })
        .limit(20);

      return ApiResponse.success(res, 'Diagnosis history', history);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  // Admin: create/update diagnosis rules
  static async createRule(req: AuthenticatedRequest, res: Response) {
    try {
      const rule = await DiagnosisRuleModel.create({
        ...req.body,
        createdBy: new mongoose.Types.ObjectId(req.user!.id),
      });
      return ApiResponse.success(res, 'Diagnosis rule created', rule, 201);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }

  static async updateRule(req: AuthenticatedRequest, res: Response) {
    try {
      const rule = await DiagnosisRuleModel.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
      if (!rule) return ApiResponse.error(res, 'Rule not found', 404);
      return ApiResponse.success(res, 'Rule updated', rule);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }
}
