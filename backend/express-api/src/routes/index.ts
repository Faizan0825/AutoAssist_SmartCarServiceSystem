import { Router } from 'express';
import authRoutes from './auth.routes.js';
import serviceRoutes from './service.routes.js';
import vehicleRoutes from './vehicle.routes.js';
import diagnosisRoutes from './diagnosis.routes.js';
import serviceRequestRoutes from './serviceRequest.routes.js';
import bidRoutes from './bid.routes.js';
import repairHistoryRoutes from './repairHistory.routes.js';
import sparePartsRoutes from './spareParts.routes.js';
import reviewRoutes from './review.routes.js';
import chatRoutes from './chat.routes.js';
import adminRoutes from './admin.routes.js';
import notificationRoutes from './notification.routes.js';
import complaintRoutes from './complaint.routes.js';

const apiRouter = Router();

apiRouter.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'AutoAssist Smart Car Service API',
    version: '2.0',
  });
});

apiRouter.use('/auth', authRoutes);
apiRouter.use('/services', serviceRoutes);
apiRouter.use('/vehicles', vehicleRoutes);
apiRouter.use('/diagnosis', diagnosisRoutes);
apiRouter.use('/requests', serviceRequestRoutes);
apiRouter.use('/bids', bidRoutes);
apiRouter.use('/repair-history', repairHistoryRoutes);
apiRouter.use('/parts', sparePartsRoutes);
apiRouter.use('/reviews', reviewRoutes);
apiRouter.use('/chat', chatRoutes);
apiRouter.use('/admin', adminRoutes);
apiRouter.use('/notifications', notificationRoutes);
apiRouter.use('/complaints', complaintRoutes);

export default apiRouter;
