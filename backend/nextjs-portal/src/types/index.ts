export type ServiceStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'IN_PROGRESS'
  | 'AWAITING_PARTS'
  | 'COMPLETED'
  | 'CANCELLED';

export interface Booking {
  id: string;
  userId: string;
  vehicleId: string;
  serviceType: string;
  status: ServiceStatus;
  scheduledDate: string;
  notes?: string;
  estimatedCost?: number;
  currentStage?: string;
  createdAt: string;
}

export interface MetricSummary {
  activeJobs: number;
  pendingApprovals: number;
  completedToday: number;
  revenueToday: number;
}
