import { Router } from 'express';
import { DiagnosisController } from '../controllers/diagnosis.controller.js';
import { authenticate, requirePermission } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(authenticate);

// GET all active diagnosis rules
router.get('/', DiagnosisController.getRules);

// POST run diagnosis with symptoms
router.post('/run', DiagnosisController.runDiagnosis);

// GET diagnosis history for logged-in user
router.get('/history', DiagnosisController.getDiagnosisHistory);

// ADMIN: create a new rule
router.post('/rules', requirePermission('catalog.manage'), DiagnosisController.createRule);

// ADMIN: update a rule
router.patch('/rules/:id', requirePermission('catalog.manage'), DiagnosisController.updateRule);

export default router;
