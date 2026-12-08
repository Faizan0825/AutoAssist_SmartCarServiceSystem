import { Router } from 'express';
import { z } from 'zod';
import { AuthController } from '../controllers/auth.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import { accountLimit, codeLimit, loginLimit, registerLimit } from '../middlewares/rateLimit.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { coordinatesSchema, profileSchema, verificationSchema } from '../services/profile.service.js';
import { route } from '../utils/httpError.js';
import { phoneSchema } from '../utils/phone.js';

const router = Router();

const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(200);
const newPassword = z
  .string()
  .min(8, 'Please choose a password with at least 8 characters')
  .refine((value) => Buffer.byteLength(value) <= 72, 'Please choose a shorter password');
const role = z.enum(['CUSTOMER', 'MECHANIC']);
const acceptedTerms = z.literal(true, 'Please accept the terms and the privacy policy');
const channel = z.enum(['EMAIL', 'SMS']);

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(80),
  email,
  password: newPassword,
  phone: phoneSchema,
  role: role.default('CUSTOMER'),
  acceptedTerms,
});
const loginSchema = z.object({ email, password: z.string().min(1).max(200), remember: z.boolean().optional() });
const googleSchema = z.object({
  idToken: z.string().min(1).max(5000),
  role: role.optional(),
  phone: phoneSchema.optional(),
  acceptedTerms: z.boolean().optional(),
});

router.post('/register', registerLimit, validate(registerSchema), route(AuthController.register));
router.post('/login', loginLimit, accountLimit, validate(loginSchema), route(AuthController.login));
router.post('/google', registerLimit, validate(googleSchema), route(AuthController.google));
router.post(
  '/refresh',
  validate(z.object({ refreshToken: z.string().min(1).max(200) })),
  route(AuthController.refresh)
);
router.post('/forgot-password', loginLimit, validate(z.object({ email })), route(AuthController.forgotPassword));
router.post(
  '/reset-password',
  loginLimit,
  accountLimit,
  validate(z.object({ email, token: z.string().trim().min(6).max(6), newPassword })),
  route(AuthController.resetPassword)
);
router.get('/mechanics/:id', route(AuthController.getMechanicPublicProfile));

router.use(authenticate);
router.post('/logout', route(AuthController.logout));
router.post(
  '/change-password',
  codeLimit,
  validate(z.object({ newPassword, currentPassword: z.string().max(200).optional() })),
  route(AuthController.changePassword)
);
router.post('/verification-code', codeLimit, validate(z.object({ channel })), route(AuthController.sendVerificationCode));
router.post(
  '/verify',
  validate(z.object({ channel, code: z.string().trim().length(6, 'Enter the six digits of the code') })),
  route(AuthController.verifyCode)
);
router.post(
  '/fcm-token',
  validate(z.object({ fcmToken: z.string().min(10).max(500) })),
  route(AuthController.saveFcmToken)
);
router.get('/profile', route(AuthController.getProfile));
router.patch('/profile', validate(profileSchema), route(AuthController.updateProfile));
router.patch(
  '/availability',
  authorize(['MECHANIC']),
  validate(z.object({ isAvailable: z.boolean().optional(), coordinates: coordinatesSchema.optional() })),
  route(AuthController.toggleAvailability)
);
router.post(
  '/mechanic-verification',
  authorize(['MECHANIC']),
  validate(verificationSchema),
  route(AuthController.submitVerification)
);
router.post('/deletion', codeLimit, validate(z.object({ password: z.string().max(200).optional() })), route(AuthController.requestDeletion));
router.delete('/deletion', route(AuthController.cancelDeletion));
router.put('/blocks/:userId', route(AuthController.block));
router.delete('/blocks/:userId', route(AuthController.unblock));

export default router;
