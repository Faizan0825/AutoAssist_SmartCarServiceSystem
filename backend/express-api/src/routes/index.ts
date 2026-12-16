import { Router } from 'express';
import { authenticate, limitStaff, refuseDuringMaintenance } from '../middlewares/auth.middleware.js';
import adminRoutes from './admin.routes.js';
import assistantRoutes from './assistant.routes.js';
import authRoutes from './auth.routes.js';
import bidRoutes from './bid.routes.js';
import chatRoutes from './chat.routes.js';
import complaintRoutes from './complaint.routes.js';
import configRoutes from './config.routes.js';
import diagnosisRoutes from './diagnosis.routes.js';
import fileRoutes from './file.routes.js';
import notificationRoutes from './notification.routes.js';
import paymentRoutes from './payment.routes.js';
import placesRoutes from './places.routes.js';
import repairHistoryRoutes from './repairHistory.routes.js';
import reviewRoutes from './review.routes.js';
import serviceRoutes from './service.routes.js';
import serviceRequestRoutes from './serviceRequest.routes.js';
import sparePartsRoutes from './spareParts.routes.js';
import vehicleRoutes from './vehicle.routes.js';

const apiRouter = Router();
const marketplace = [authenticate, limitStaff, refuseDuringMaintenance];

apiRouter.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), service: 'AutoAssist API', version: '3.0' });
});

apiRouter.use('/config', configRoutes);
apiRouter.use('/auth', authRoutes);
apiRouter.use('/files', fileRoutes);
apiRouter.use('/notifications', notificationRoutes);
apiRouter.use('/complaints', complaintRoutes);
apiRouter.use('/diagnosis', diagnosisRoutes);
apiRouter.use('/parts', sparePartsRoutes);
apiRouter.use('/places', placesRoutes);
apiRouter.use('/reviews', reviewRoutes);
apiRouter.use('/admin', adminRoutes);

apiRouter.use('/requests', marketplace, serviceRequestRoutes);
apiRouter.use('/bids', marketplace, bidRoutes);
apiRouter.use('/vehicles', marketplace, vehicleRoutes);
apiRouter.use('/services', marketplace, serviceRoutes);
apiRouter.use('/repair-history', marketplace, repairHistoryRoutes);
apiRouter.use('/assistant', authenticate, refuseDuringMaintenance, assistantRoutes);
apiRouter.use('/chat', authenticate, refuseDuringMaintenance, chatRoutes);
// Payments stay possible during maintenance: the repair has already been done
apiRouter.use('/payments', authenticate, paymentRoutes);

export default apiRouter;
