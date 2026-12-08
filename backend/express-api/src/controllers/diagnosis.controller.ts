import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { DiagnosisRuleModel } from '../models/diagnosisRule.model.js';
import { DiagnosisSessionModel } from '../models/diagnosisSession.model.js';

const SEVERITY_ORDER = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };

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
    try {
      const { vehicleId, symptoms } = req.body as { vehicleId?: string; symptoms: string[] };

      if (!symptoms || symptoms.length === 0) {
        return ApiResponse.error(res, 'At least one symptom is required', 400);
      }

      // Find rules whose symptomTags overlap with reported symptoms (case-insensitive)
      const lowerSymptoms = symptoms.map((s: string) => s.toLowerCase());
      const allRules = await DiagnosisRuleModel.find({ isActive: true });

      const scored = allRules
        .map((rule) => {
          const matches = rule.symptomTags.filter((tag) =>
            lowerSymptoms.some((s) => s.includes(tag.toLowerCase()) || tag.toLowerCase().includes(s))
          ).length;
          return { rule, matches };
        })
        .filter((r) => r.matches > 0)
        .sort((a, b) => {
          if (b.matches !== a.matches) return b.matches - a.matches;
          return (SEVERITY_ORDER[b.rule.severity] || 0) - (SEVERITY_ORDER[a.rule.severity] || 0);
        })
        .slice(0, 5);

      if (scored.length === 0) {
        return ApiResponse.success(res, 'No matching diagnosis rules found', {
          matched: false,
          session: null,
          results: [],
        });
      }

      const topRule = scored[0].rule;
      const allCauses = [...new Set(scored.flatMap((r) => r.rule.possibleCauses))];
      const topSeverity = scored.reduce(
        (max, r) =>
          (SEVERITY_ORDER[r.rule.severity] || 0) > (SEVERITY_ORDER[max] || 0) ? r.rule.severity : max,
        'LOW' as 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
      );

      const session = await DiagnosisSessionModel.create({
        customerId: new mongoose.Types.ObjectId(req.user!.id),
        vehicleId: vehicleId ? new mongoose.Types.ObjectId(vehicleId) : undefined,
        symptoms,
        matchedRules: scored.map((r) => r.rule._id),
        possibleCauses: allCauses,
        severity: topSeverity,
        recommendedAction: topRule.recommendedAction,
        serviceCategory: topRule.serviceCategory,
      });

      return ApiResponse.success(res, 'Diagnosis complete', {
        matched: true,
        sessionId: session._id,
        severity: topSeverity,
        possibleCauses: allCauses,
        recommendedAction: topRule.recommendedAction,
        serviceCategory: topRule.serviceCategory,
        results: scored.map((r) => ({
          rule: r.rule,
          matchCount: r.matches,
        })),
      });
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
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
      const rule = await DiagnosisRuleModel.findByIdAndUpdate(req.params.id, req.body, { new: true });
      if (!rule) return ApiResponse.error(res, 'Rule not found', 404);
      return ApiResponse.success(res, 'Rule updated', rule);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }
}
