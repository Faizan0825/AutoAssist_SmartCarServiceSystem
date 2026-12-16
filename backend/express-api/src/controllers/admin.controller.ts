import { Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { NOTIFICATION_TEXTS } from '../config/notificationTexts.js';
import { PERMISSIONS, Permission, ROLE_PERMISSIONS } from '../config/permissions.js';
import { AuthenticatedRequest, can } from '../middlewares/auth.middleware.js';
import { ActivityLogModel } from '../models/activityLog.model.js';
import { BidModel } from '../models/bid.model.js';
import { ComplaintModel } from '../models/complaint.model.js';
import { PaymentModel } from '../models/payment.model.js';
import { getSettings, PlatformSettingsModel } from '../models/platformSettings.model.js';
import { ReviewModel } from '../models/review.model.js';
import { ServiceAreaModel } from '../models/serviceArea.model.js';
import { ServiceCategoryModel } from '../models/serviceCategory.model.js';
import { ACTIVE_JOB_STATUSES, REQUEST_STATUSES, ServiceRequestModel, WARRANTY_STATES } from '../models/serviceRequest.model.js';
import { ADMIN_ROLES, UserModel } from '../models/user.model.js';
import { VehicleModel } from '../models/vehicle.model.js';
import { deleteAccount } from '../services/accountDeletion.service.js';
import { audit, verifyAuditLog } from '../services/audit.service.js';
import { endSessions, hashPassword } from '../services/auth.service.js';
import { cancelRequest, resolveDispute } from '../services/booking.service.js';
import { reloadCategoryNames } from '../services/catalog.service.js';
import { delivery } from '../services/delivery.service.js';
import { assertOwnFiles } from '../services/file.service.js';
import { emitSocketEvent, notify, NotificationService, pushReady } from '../services/notification.service.js';
import { analytics } from '../services/analytics.service.js';
import { financeSummary, overview, suspiciousOffers } from '../services/overview.service.js';
import { confirmPayment, refundPayment } from '../services/payment.service.js';
import { Table, toCsv, toXlsx } from '../services/report.service.js';
import { REQUEST_POPULATE } from '../services/requestView.service.js';
import { refreshRating } from '../services/review.service.js';
import { google } from '../services/auth.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpError } from '../utils/httpError.js';
import { rupees } from '../utils/wording.js';

type Query = Record<string, any>;
const PAGE = 25;
const MAX_EXPORT = 20_000;

const query = (req: AuthenticatedRequest, name: string) =>
  typeof req.query[name] === 'string' ? (req.query[name] as string).trim().slice(0, 100) : '';
const contains = (text: string) => ({ $regex: text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' });

/** The chosen period in Pakistan time; the last 30 days when nothing is chosen. */
function period(req: AuthenticatedRequest) {
  const day = (value: string, end: boolean) => {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T${end ? '23:59:59.999' : '00:00:00'}+05:00`) : null;
    return date && !Number.isNaN(date.getTime()) ? date : null;
  };
  const to = day(query(req, 'to'), true) || new Date();
  return { from: day(query(req, 'from'), false) || new Date(to.getTime() - 30 * 86_400_000), to };
}
const chosenPeriod = (req: AuthenticatedRequest, field = 'createdAt'): Query => {
  if (!query(req, 'from') && !query(req, 'to')) return {};
  const { from, to } = period(req);
  return { [field]: { $gte: from, $lte: to } };
};

async function paged(model: any, filter: Query, req: AuthenticatedRequest, build: (find: any) => any, sort: Query = { createdAt: -1 }) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const [items, total] = await Promise.all([
    build(model.find(filter).sort(sort).skip((page - 1) * PAGE).limit(PAGE)),
    model.countDocuments(filter),
  ]);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / PAGE)) };
}

async function idsOfPeople(text: string) {
  return UserModel.find({ $or: [{ name: contains(text) }, { email: contains(text) }, { phone: contains(text) }] })
    .limit(500)
    .distinct('_id');
}

function peopleFilter(req: AuthenticatedRequest, role: 'CUSTOMER' | 'MECHANIC'): Query {
  const text = query(req, 'q');
  const status = query(req, 'status');
  const byStatus: Record<string, Query> = {
    SUSPENDED: { accountStatus: 'SUSPENDED' },
    DELETION: { deletionRequestedAt: { $ne: null }, accountStatus: { $ne: 'DELETED' } },
    PENDING: { verificationStatus: 'PENDING' },
    VERIFIED: { isApproved: true, accountStatus: 'ACTIVE' },
    REJECTED: { verificationStatus: 'REJECTED' },
    INCOMPLETE: { verificationStatus: 'UNSUBMITTED', isApproved: false },
    ONLINE: { isApproved: true, isAvailable: true, accountStatus: 'ACTIVE' },
  };
  return {
    role,
    accountStatus: { $ne: 'DELETED' },
    ...(text && { $or: [{ name: contains(text) }, { email: contains(text) }, { phone: contains(text) }, { workshopName: contains(text) }] }),
    ...chosenPeriod(req),
    ...byStatus[status],
  };
}

async function requestFilter(req: AuthenticatedRequest): Promise<Query> {
  const text = query(req, 'q');
  const status = query(req, 'status');
  const groups: Record<string, Query> = {
    ACTIVE: { status: { $in: ACTIVE_JOB_STATUSES } },
    WAITING: { status: { $in: ['OPEN', 'BIDDING'] } },
  };
  const people = text ? await idsOfPeople(text) : [];
  return {
    ...chosenPeriod(req),
    ...(groups[status] || (REQUEST_STATUSES.includes(status as any) && { status })),
    ...(query(req, 'category') && { serviceCategory: query(req, 'category') }),
    ...(query(req, 'emergency') === '1' && { isEmergency: true }),
    ...(text && {
      $or: [
        { requestNumber: contains(text) },
        { carModelName: contains(text) },
        { customerId: { $in: people } },
        { assignedMechanicId: { $in: people } },
      ],
    }),
  };
}

async function paymentFilter(req: AuthenticatedRequest): Promise<Query> {
  const text = query(req, 'q');
  const status = query(req, 'status');
  const people = text ? await idsOfPeople(text) : [];
  const requests = text ? await ServiceRequestModel.find({ requestNumber: contains(text) }).limit(100).distinct('_id') : [];
  return {
    ...chosenPeriod(req),
    ...(status === 'COMMISSION_DUE'
      ? { status: { $in: ['PAID', 'REFUNDED'] }, commissionSettledAt: null }
      : ['PENDING', 'AWAITING_MECHANIC', 'PAID', 'REFUNDED'].includes(status) && { status }),
    ...(text && {
      $or: [
        { invoiceNumber: contains(text) }, { customerId: { $in: people } },
        { mechanicId: { $in: people } }, { requestId: { $in: requests } },
      ],
    }),
  };
}

async function ticketFilter(req: AuthenticatedRequest): Promise<Query> {
  const text = query(req, 'q');
  const status = query(req, 'status');
  const people = text ? await idsOfPeople(text) : [];
  return {
    ...chosenPeriod(req),
    ...(status === 'UNRESOLVED' ? { status: { $in: ['OPEN', 'IN_REVIEW'] } } : status && { status }),
    ...(query(req, 'priority') && { priority: query(req, 'priority') }),
    ...(query(req, 'mine') === '1' && { assignedTo: req.user!.id }),
    ...(text && { $or: [{ ticketNumber: contains(text) }, { subject: contains(text) }, { userId: { $in: people } }, { aboutUserId: { $in: people } }] }),
  };
}

const PERSON = 'name email phone avatarId';
const PAYMENT_POPULATE = [
  { path: 'requestId', select: 'requestNumber carModelName serviceCategory status' },
  { path: 'customerId', select: 'name phone' },
  { path: 'mechanicId', select: 'name phone' },
];
const TICKET_POPULATE = [
  { path: 'userId', select: `${PERSON} role` },
  { path: 'aboutUserId', select: `${PERSON} role` },
  { path: 'assignedTo', select: 'name' },
  { path: 'resolvedBy', select: 'name' },
  { path: 'requestId', select: 'requestNumber carModelName status agreedPrice' },
  { path: 'activity.byId', select: 'name role' },
];

/** Identity numbers and documents are only for the people who verify mechanics. */
function personView(user: any, req: AuthenticatedRequest) {
  const json = user.toJSON();
  if (!can(req.user, 'mechanics.verify')) {
    delete json.cnic;
    delete json.documents;
  }
  delete json.savedAddresses;
  delete json.blockedUserIds;
  return json;
}

async function findPerson(id: string, req: AuthenticatedRequest) {
  const user = await UserModel.findOne({ _id: id, role: { $in: ['CUSTOMER', 'MECHANIC'] } });
  if (!user || !can(req.user, user.role === 'CUSTOMER' ? 'customers.read' : 'mechanics.read')) {
    throw new HttpError(404, 'Account not found');
  }
  return user;
}

export const reason = z.string().trim().min(5, 'Please give a reason of at least 5 characters').max(500);

const symptom = z.object({ en: z.string().trim().min(1).max(60), ur: z.string().trim().max(60).optional() });
export const categorySchema = z.object({
  key: z.string().trim().toUpperCase().regex(/^[A-Z0-9_]{2,50}$/, 'Use letters, numbers and _ for the code'),
  name: z.string().trim().min(2).max(60),
  nameUr: z.string().trim().max(60).optional(),
  icon: z.string().trim().max(30).optional(),
  iconFileId: z.string().length(24).nullable().optional(),
  symptoms: z.array(symptom).max(20).optional(),
  subcategories: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
  isEmergency: z.boolean().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
});

const areaFields = z.object({
  city: z.string().trim().min(2, 'Enter the city').max(60),
  zone: z.string().trim().max(60).optional(),
  center: z.tuple([z.number().min(60).max(78), z.number().min(23).max(38)], 'Choose a place in Pakistan'),
  coverageKm: z.number().min(1).max(500),
  matchRadiusKm: z.number().min(1).max(200),
  maxMatchRadiusKm: z.number().min(1).max(200),
  emergencyEnabled: z.boolean(),
  isActive: z.boolean(),
});
export const areaSchema = areaFields.refine((area) => area.maxMatchRadiusKm >= area.matchRadiusKm, 'The largest radius must not be smaller than the normal one');

const template = z.object({ title: z.string().trim().max(80).optional(), body: z.string().trim().max(300).optional() });
export const settingsSchema = z
  .object({
    commissionPercent: z.number().min(0).max(50),
    serviceFee: z.number().int().min(0).max(10_000),
    minOfferMinutes: z.number().int().min(1).max(1440),
    maxOfferMinutes: z.number().int().min(5).max(10_080),
    defaultRadiusKm: z.number().min(1).max(200),
    maxActiveJobs: z.number().int().min(1).max(50),
    customerCancelUntil: z.enum(['CONFIRMED', 'EN_ROUTE', 'ARRIVED']),
    requireEmailVerification: z.boolean(),
    requirePhoneVerification: z.boolean(),
    requireCertificate: z.boolean(),
    cashEnabled: z.boolean(),
    warrantyDays: z.number().int().min(0).max(90),
    languages: z.array(z.enum(['en', 'ur'])).min(1),
    notificationTemplates: z.partialRecord(z.enum(Object.keys(NOTIFICATION_TEXTS) as [string, ...string[]]), template),
    supportPhone: z.string().trim().max(30),
    supportEmail: z.string().trim().max(100),
    maintenanceMode: z.boolean(),
    maintenanceMessage: z.string().trim().min(5).max(200),
  })
  .partial();

export class AdminController {
  /** Warranty claims, the open ones first. */
  static async warrantyClaims(req: AuthenticatedRequest, res: Response) {
    const status = WARRANTY_STATES.find((value) => value === req.query.status);
    const claims = await ServiceRequestModel.find({ warrantyClaim: { $exists: true }, ...(status && { 'warrantyClaim.status': status }) })
      .select('requestNumber serviceCategory carModelName customerId assignedMechanicId completedAt warrantyClaim agreedPrice')
      .populate('customerId', 'name phone')
      .populate('assignedMechanicId', 'name phone workshopName')
      .sort({ 'warrantyClaim.createdAt': -1 })
      .limit(200)
      .lean();
    const order = { OPEN: 0, FIXED: 1, REJECTED: 2 } as const;
    claims.sort((a, b) => order[a.warrantyClaim!.status] - order[b.warrantyClaim!.status]);
    return ApiResponse.success(res, 'Warranty claims', { claims });
  }

  static async me(req: AuthenticatedRequest, res: Response) {
    const user = await UserModel.findById(req.user!.id);
    return ApiResponse.success(res, 'Signed in', {
      user,
      adminRole: req.user!.adminRole,
      permissions: req.user!.adminRole ? ROLE_PERMISSIONS[req.user!.adminRole] : [],
    });
  }

  static async overview(req: AuthenticatedRequest, res: Response) {
    return ApiResponse.success(res, 'Overview', await overview(period(req), can(req.user, 'finance.read')));
  }

  static async analytics(req: AuthenticatedRequest, res: Response) {
    return ApiResponse.success(res, 'Analytics', await analytics(period(req)));
  }

  static async search(req: AuthenticatedRequest, res: Response) {
    const text = query(req, 'q');
    if (text.length < 2) return ApiResponse.success(res, 'Results', []);
    const allow = (permission: Permission) => can(req.user, permission);
    const roles = [allow('customers.read') && 'CUSTOMER', allow('mechanics.read') && 'MECHANIC'].filter(Boolean) as ('CUSTOMER' | 'MECHANIC')[];
    const [people, requests, payments, tickets] = await Promise.all([
      roles.length
        ? UserModel.find({
            role: { $in: roles },
            accountStatus: { $ne: 'DELETED' },
            $or: [{ name: contains(text) }, { email: contains(text) }, { phone: contains(text) }],
          }).select('name email role').limit(6).lean()
        : [],
      allow('requests.read')
        ? ServiceRequestModel.find({ $or: [{ requestNumber: contains(text) }, { carModelName: contains(text) }] })
            .select('requestNumber carModelName status').sort({ createdAt: -1 }).limit(6).lean()
        : [],
      allow('finance.read') ? PaymentModel.find({ invoiceNumber: contains(text) }).select('invoiceNumber total').limit(4).lean() : [],
      allow('tickets.read')
        ? ComplaintModel.find({ $or: [{ ticketNumber: contains(text) }, { subject: contains(text) }] })
            .select('ticketNumber subject').limit(4).lean()
        : [],
    ]);
    return ApiResponse.success(res, 'Results', [
      ...people.map((p) => ({ kind: p.role, id: p._id, title: p.name, detail: p.email })),
      ...requests.map((r) => ({ kind: 'REQUEST', id: r._id, title: r.requestNumber, detail: `${r.carModelName} · ${r.status}` })),
      ...payments.map((p) => ({ kind: 'PAYMENT', id: p._id, title: p.invoiceNumber, detail: rupees(p.total) })),
      ...tickets.map((t) => ({ kind: 'TICKET', id: t._id, title: t.ticketNumber, detail: t.subject })),
    ]);
  }

  // ----- Customers and mechanics -----

  static listPeople(role: 'CUSTOMER' | 'MECHANIC') {
    return async (req: AuthenticatedRequest, res: Response) => {
      const result = await paged(UserModel, peopleFilter(req, role), req, (find) => find);
      return ApiResponse.success(res, 'Accounts', { ...result, items: result.items.map((user: any) => personView(user, req)) });
    };
  }

  static async person(req: AuthenticatedRequest, res: Response) {
    const user = await findPerson(req.params.id, req);
    const isCustomer = user.role === 'CUSTOMER';
    const mine = isCustomer ? { customerId: user._id } : { assignedMechanicId: user._id };
    const [requests, vehicles, reviews, offers, tickets, payments, earnings, feedback] = await Promise.all([
      can(req.user, 'requests.read') ? ServiceRequestModel.find(mine).populate(REQUEST_POPULATE).sort({ createdAt: -1 }).limit(30) : [],
      isCustomer ? VehicleModel.find({ userId: user._id, isDeleted: { $ne: true } }) : [],
      ReviewModel.find(isCustomer ? { customerId: user._id } : { mechanicId: user._id })
        .populate('customerId', 'name').populate('mechanicId', 'name').sort({ createdAt: -1 }).limit(30),
      isCustomer ? [] : BidModel.aggregate([{ $match: { mechanicId: user._id } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
      can(req.user, 'tickets.read')
        ? ComplaintModel.find({ $or: [{ userId: user._id }, { aboutUserId: user._id }] }).populate(TICKET_POPULATE).sort({ createdAt: -1 }).limit(30)
        : [],
      can(req.user, 'finance.read')
        ? PaymentModel.find(isCustomer ? { customerId: user._id } : { mechanicId: user._id }).populate(PAYMENT_POPULATE).sort({ createdAt: -1 }).limit(50)
        : [],
      can(req.user, 'finance.read') && !isCustomer
        ? PaymentModel.aggregate([
            { $match: { mechanicId: user._id, status: 'PAID' } },
            { $group: { _id: null, jobs: { $sum: 1 }, gross: { $sum: '$total' }, commission: { $sum: '$commission' }, net: { $sum: '$mechanicNet' } } },
          ])
        : [],
      isCustomer
        ? ServiceRequestModel.find({ customerId: user._id, customerFeedback: { $exists: true } })
            .select('+customerFeedback requestNumber').sort({ createdAt: -1 }).limit(30)
        : [],
    ]);
    return ApiResponse.success(res, 'Account', {
      user: personView(user, req), requests, vehicles, reviews, tickets, payments,
      offers: Object.fromEntries(offers.map((row: any) => [row._id, row.count])),
      earnings: earnings[0] || null,
      feedback,
    });
  }

  static async setSuspension(req: AuthenticatedRequest, res: Response) {
    const user = await findPerson(req.params.id, req);
    const { suspended, reason } = req.body;
    if (user.accountStatus === 'DELETED') throw new HttpError(409, 'This account was deleted');
    user.accountStatus = suspended ? 'SUSPENDED' : 'ACTIVE';
    user.suspendedReason = suspended ? reason : undefined;
    if (suspended && user.role === 'MECHANIC') user.isAvailable = false;
    await user.save();
    if (suspended) {
      await endSessions(user._id.toString());
      // Offers of a suspended mechanic could not be booked any more
      await BidModel.updateMany({ mechanicId: user._id, status: 'PENDING' }, { status: 'WITHDRAWN' });
    }
    await audit(req.user!, {
      action: suspended ? 'ACCOUNT_SUSPENDED' : 'ACCOUNT_REACTIVATED', targetType: 'User', targetId: req.params.id,
      details: `${user.name}: ${reason}`,
    });
    return ApiResponse.success(res, suspended ? 'Account suspended' : 'Account active again', personView(user, req));
  }

  static async deletePerson(req: AuthenticatedRequest, res: Response) {
    await findPerson(req.params.id, req);
    await deleteAccount(req.params.id);
    await audit(req.user!, { action: 'ACCOUNT_DELETED', targetType: 'User', targetId: req.params.id, details: 'On request of the owner' });
    return ApiResponse.success(res, 'The personal data was deleted');
  }

  static async decideVerification(req: AuthenticatedRequest, res: Response) {
    const { decision, reason } = req.body as { decision: 'APPROVE' | 'REJECT' | 'REQUEST_DOCUMENTS'; reason?: string };
    if (decision !== 'APPROVE' && !reason) throw new HttpError(400, 'Please tell the mechanic what is missing or wrong');
    const approve = decision === 'APPROVE';
    const user = await UserModel.findOneAndUpdate(
      { _id: req.params.id, role: 'MECHANIC', accountStatus: { $ne: 'DELETED' }, ...(approve && { verificationStatus: { $ne: 'VERIFIED' } }) },
      approve
        ? { isApproved: true, verificationStatus: 'VERIFIED', $unset: { verificationNote: 1 } }
        : { isApproved: false, isAvailable: false, verificationStatus: 'REJECTED', verificationNote: reason },
      { new: true }
    );
    if (!user) throw new HttpError(409, approve ? 'This mechanic is already approved' : 'Mechanic not found');
    if (!approve) await BidModel.updateMany({ mechanicId: user._id, status: 'PENDING' }, { status: 'WITHDRAWN' });
    await notify(user._id, approve ? 'mechanicApproved' : 'mechanicRejected', { reason });
    emitSocketEvent(['staff', `user_${user._id}`], 'verification_updated', { mechanicId: String(user._id), status: user.verificationStatus });
    await audit(req.user!, {
      action: { APPROVE: 'MECHANIC_APPROVED', REJECT: 'MECHANIC_REJECTED', REQUEST_DOCUMENTS: 'DOCUMENTS_REQUESTED' }[decision],
      targetType: 'User', targetId: req.params.id, details: `${user.name}${reason ? `: ${reason}` : ''}`,
    });
    return ApiResponse.success(res, approve ? 'Mechanic approved' : 'The mechanic was told', personView(user, req));
  }

  // ----- Requests and live operations -----

  static async listRequests(req: AuthenticatedRequest, res: Response) {
    const result = await paged(ServiceRequestModel, await requestFilter(req), req, (find) =>
      find.select('-mediaUrls').populate(REQUEST_POPULATE)
    );
    const counts = await BidModel.aggregate([
      { $match: { requestId: { $in: result.items.map((item: any) => item._id) } } },
      { $group: { _id: '$requestId', count: { $sum: 1 } } },
    ]);
    const offers = new Map(counts.map((row) => [String(row._id), row.count]));
    return ApiResponse.success(res, 'Requests', {
      ...result,
      items: result.items.map((item: any) => ({ ...item.toJSON(), offersCount: offers.get(String(item._id)) || 0 })),
    });
  }

  static async request(req: AuthenticatedRequest, res: Response) {
    const request = await ServiceRequestModel.findById(req.params.id)
      .populate(REQUEST_POPULATE)
      .populate('statusHistory.byId', 'name role')
      .populate('cancelledBy', 'name role');
    if (!request) throw new HttpError(404, 'Request not found');
    const [bids, payment, tickets, review] = await Promise.all([
      BidModel.find({ requestId: request._id }).populate('mechanicId', 'name phone avgRating workshopName').sort({ createdAt: 1 }),
      can(req.user, 'finance.read') ? PaymentModel.findOne({ requestId: request._id }) : null,
      can(req.user, 'tickets.read') ? ComplaintModel.find({ requestId: request._id }).populate(TICKET_POPULATE) : [],
      ReviewModel.findOne({ requestId: request._id }),
    ]);
    return ApiResponse.success(res, 'Request', { request, bids, payment, tickets, review });
  }

  static async cancelRequest(req: AuthenticatedRequest, res: Response) {
    await cancelRequest({ id: req.user!.id, as: 'ADMIN' }, req.params.id, req.body.reason);
    await audit(req.user!, { action: 'REQUEST_CANCELLED', targetType: 'ServiceRequest', targetId: req.params.id, details: req.body.reason });
    return ApiResponse.success(res, 'Cancelled');
  }

  static async resolveDispute(req: AuthenticatedRequest, res: Response) {
    const { outcome, reason } = req.body;
    await resolveDispute(req.user!.id, req.params.id, outcome, reason);
    await audit(req.user!, { action: `DISPUTE_${outcome}`, targetType: 'ServiceRequest', targetId: req.params.id, details: reason });
    return ApiResponse.success(res, 'The decision was sent to both sides');
  }

  static async suspicious(_req: AuthenticatedRequest, res: Response) {
    return ApiResponse.success(res, 'Unusual activity', await suspiciousOffers());
  }

  /** The current jobs and online mechanics for the map, and jobs that take longer than agreed. */
  static async live(_req: AuthenticatedRequest, res: Response) {
    const [jobs, mechanics] = await Promise.all([
      ServiceRequestModel.find({ status: { $in: ['OPEN', 'BIDDING', 'DISPUTED', ...ACTIVE_JOB_STATUSES] } })
        .select('-mediaUrls')
        .populate(REQUEST_POPULATE)
        .populate('acceptedBidId', 'estimatedArrivalMinutes estimatedCompletionMinutes')
        .sort({ isEmergency: -1, createdAt: -1 })
        .limit(300),
      UserModel.find({ role: 'MECHANIC', isApproved: true, isAvailable: true, accountStatus: 'ACTIVE' })
        .select('name workshopName location activeJobs avgRating')
        .limit(500),
    ]);
    const now = Date.now();
    return ApiResponse.success(res, 'Live operations', {
      jobs: jobs.map((job) => {
        const json = job.toJSON() as any;
        const bid = json.acceptedBidId;
        const start = new Date(json.scheduledDate || json.bookedAt || json.createdAt).getTime();
        const since = (status: string) => json.statusHistory.findLast((entry: any) => entry.status === status)?.at;
        const isLateToArrive =
          ['ASSIGNED', 'CONFIRMED', 'EN_ROUTE'].includes(json.status) && bid && now > start + (bid.estimatedArrivalMinutes + 15) * 60_000;
        const repairStart = since('IN_PROGRESS');
        const isLateToFinish =
          json.status === 'IN_PROGRESS' && bid && repairStart &&
          now > new Date(repairStart).getTime() + bid.estimatedCompletionMinutes * 1.5 * 60_000;
        return { ...json, acceptedBidId: bid?._id, isDelayed: !!(isLateToArrive || isLateToFinish) };
      }),
      mechanics,
    });
  }

  // ----- Money -----

  static async listPayments(req: AuthenticatedRequest, res: Response) {
    const [result, summary] = await Promise.all([
      paged(PaymentModel, await paymentFilter(req), req, (find) => find.populate(PAYMENT_POPULATE)),
      financeSummary(period(req)),
    ]);
    return ApiResponse.success(res, 'Payments', { ...result, summary });
  }

  static async confirmPayment(req: AuthenticatedRequest, res: Response) {
    const payment = await confirmPayment({ _id: req.params.id }, req.user!.id);
    await audit(req.user!, {
      action: 'PAYMENT_CONFIRMED', targetType: 'Payment', targetId: req.params.id, details: `${payment.invoiceNumber}: ${req.body.reason}`,
    });
    return ApiResponse.success(res, 'Payment confirmed', payment);
  }

  static async refund(req: AuthenticatedRequest, res: Response) {
    const payment = await refundPayment(req.user!.id, req.params.id, req.body.amount, req.body.reason);
    await audit(req.user!, {
      action: 'REFUND_RECORDED', targetType: 'Payment', targetId: req.params.id,
      details: `${payment.invoiceNumber}: ${rupees(req.body.amount)}. ${req.body.reason}`,
    });
    return ApiResponse.success(res, 'Refund recorded', payment);
  }

  /** Marks the platform's share of cash jobs as received from the mechanic, or undoes that. */
  static async settleCommission(req: AuthenticatedRequest, res: Response) {
    const { ids, settled } = req.body as { ids: string[]; settled: boolean };
    const result = await PaymentModel.updateMany(
      { _id: { $in: ids }, status: { $in: ['PAID', 'REFUNDED'] }, commissionSettledAt: settled ? null : { $ne: null } },
      settled ? { commissionSettledAt: new Date() } : { $unset: { commissionSettledAt: 1 } }
    );
    await audit(req.user!, {
      action: settled ? 'COMMISSION_SETTLED' : 'COMMISSION_REOPENED', targetType: 'Payment', targetId: ids[0],
      details: `${result.modifiedCount} invoices: ${ids.join(', ')}`.slice(0, 2000),
    });
    return ApiResponse.success(res, `${result.modifiedCount} invoices updated`);
  }

  // ----- Tickets and reviews -----

  static async listTickets(req: AuthenticatedRequest, res: Response) {
    return ApiResponse.success(
      res, 'Tickets',
      await paged(ComplaintModel, await ticketFilter(req), req, (find) => find.populate(TICKET_POPULATE))
    );
  }

  static async ticket(req: AuthenticatedRequest, res: Response) {
    const ticket = await ComplaintModel.findById(req.params.id).populate(TICKET_POPULATE);
    if (!ticket) throw new HttpError(404, 'Ticket not found');
    return ApiResponse.success(res, 'Ticket', ticket);
  }

  static async updateTicket(req: AuthenticatedRequest, res: Response) {
    const { status, priority, assignedTo, answer, note } = req.body;
    const ticket = await ComplaintModel.findById(req.params.id);
    if (!ticket) throw new HttpError(404, 'Ticket not found');
    if (assignedTo) {
      const officer = await UserModel.findOne({ _id: assignedTo, role: 'ADMIN', accountStatus: 'ACTIVE' });
      if (!officer || !officer.adminRole || !ROLE_PERMISSIONS[officer.adminRole].includes('tickets.manage')) {
        throw new HttpError(400, 'This person does not handle tickets');
      }
    }
    if (['RESOLVED', 'DISMISSED'].includes(status) && !answer && !ticket.adminNote) {
      throw new HttpError(400, 'Please write an answer before closing the ticket');
    }
    const changes: string[] = [];
    if (status && status !== ticket.status) {
      changes.push(`${ticket.status} → ${status}`);
      ticket.status = status;
      const isDone = ['RESOLVED', 'DISMISSED'].includes(status);
      ticket.resolvedBy = isDone ? new mongoose.Types.ObjectId(req.user!.id) : undefined;
      ticket.resolvedAt = isDone ? new Date() : undefined;
    }
    if (priority && priority !== ticket.priority) {
      changes.push(`Priority ${priority}`);
      ticket.priority = priority;
    }
    if (assignedTo !== undefined) {
      ticket.assignedTo = assignedTo || undefined;
      changes.push(assignedTo ? 'Assigned' : 'Not assigned');
    }
    if (answer) {
      ticket.adminNote = answer;
      changes.push('Answered');
    }
    if (!changes.length && !note) throw new HttpError(400, 'Nothing was changed');
    ticket.activity.push({
      byId: new mongoose.Types.ObjectId(req.user!.id), action: changes.join(', ') || 'Note', note: note || answer, at: new Date(),
    });
    await ticket.save();
    if (answer) await notify(ticket.userId, 'ticketUpdated', { ticket: ticket.ticketNumber, reason: answer }, { ticketId: req.params.id });
    await audit(req.user!, {
      action: 'TICKET_UPDATED', targetType: 'Complaint', targetId: req.params.id, details: `${ticket.ticketNumber}: ${changes.join(', ') || 'Note'}`,
    });
    return ApiResponse.success(res, 'Ticket saved', await ticket.populate(TICKET_POPULATE));
  }

  static async listReviews(req: AuthenticatedRequest, res: Response) {
    const filter = query(req, 'status') === 'REPORTED' ? { reportedBy: { $ne: null } } : query(req, 'status') === 'HIDDEN' ? { isHidden: true } : {};
    return ApiResponse.success(
      res, 'Reviews',
      await paged(ReviewModel, filter, req, (find) =>
        find.populate('customerId', 'name').populate('mechanicId', 'name').populate('requestId', 'requestNumber')
      )
    );
  }

  static async moderateReview(req: AuthenticatedRequest, res: Response) {
    const { isHidden, reason } = req.body;
    const review = await ReviewModel.findByIdAndUpdate(
      req.params.id, { isHidden, $unset: { reportedBy: 1, reportReason: 1 } }, { new: true }
    );
    if (!review) throw new HttpError(404, 'Review not found');
    await refreshRating(review.mechanicId);
    await audit(req.user!, {
      action: isHidden ? 'REVIEW_HIDDEN' : 'REVIEW_SHOWN', targetType: 'Review', targetId: req.params.id, details: reason,
    });
    return ApiResponse.success(res, isHidden ? 'Review hidden' : 'Review visible', review);
  }

  // ----- Categories, areas and settings -----

  static async listCategories(_req: AuthenticatedRequest, res: Response) {
    return ApiResponse.success(res, 'Categories', await ServiceCategoryModel.find().sort({ sortOrder: 1 }));
  }

  static async saveCategory(req: AuthenticatedRequest, res: Response) {
    const { key, iconFileId, ...data } = req.body;
    if (iconFileId) await assertOwnFiles([iconFileId], req.user!.id, 'CATEGORY');
    const icon = iconFileId === undefined ? {} : iconFileId ? { iconFileId } : { $unset: { iconFileId: 1 } };
    // The code stays the same for ever, because requests refer to it
    const category = req.params.id
      ? await ServiceCategoryModel.findByIdAndUpdate(req.params.id, { ...data, ...icon }, { new: true, runValidators: true })
      : await ServiceCategoryModel.create({ key, ...data, ...(iconFileId && { iconFileId }) });
    if (!category) throw new HttpError(404, 'Category not found');
    await reloadCategoryNames();
    await audit(req.user!, {
      action: req.params.id ? 'CATEGORY_CHANGED' : 'CATEGORY_CREATED', targetType: 'ServiceCategory',
      targetId: category._id.toString(), details: category.name,
    });
    return ApiResponse.success(res, 'Category saved', category, req.params.id ? 200 : 201);
  }

  static async listAreas(_req: AuthenticatedRequest, res: Response) {
    return ApiResponse.success(res, 'Areas', await ServiceAreaModel.find().sort({ city: 1, zone: 1 }));
  }

  static async saveArea(req: AuthenticatedRequest, res: Response) {
    const area = req.params.id
      ? await ServiceAreaModel.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true })
      : await ServiceAreaModel.create(req.body);
    if (!area) throw new HttpError(404, 'Area not found');
    await audit(req.user!, {
      action: req.params.id ? 'AREA_CHANGED' : 'AREA_CREATED', targetType: 'ServiceArea', targetId: area._id.toString(),
      details: [area.city, area.zone].filter(Boolean).join(', '),
    });
    return ApiResponse.success(res, 'Area saved', area, req.params.id ? 200 : 201);
  }

  static async settings(_req: AuthenticatedRequest, res: Response) {
    return ApiResponse.success(res, 'Settings', {
      settings: await getSettings(),
      notificationTexts: NOTIFICATION_TEXTS,
      integrations: { google: google.enabled, email: delivery.emailReady, sms: delivery.smsReady, push: pushReady(), easypaisa: false, jazzcash: false },
    });
  }

  static async updateSettings(req: AuthenticatedRequest, res: Response) {
    const before = await getSettings();
    const next = { ...before, ...req.body };
    if (next.minOfferMinutes > next.maxOfferMinutes) throw new HttpError(400, 'The shortest offer time must not be longer than the longest');
    const settings = await PlatformSettingsModel.findByIdAndUpdate('platform', req.body, { new: true, runValidators: true });
    const changed = Object.keys(req.body)
      .filter((key) => JSON.stringify((before as any)[key]) !== JSON.stringify(req.body[key]))
      .map((key) => (key === 'notificationTemplates' ? key : `${key}: ${(before as any)[key]} → ${req.body[key]}`));
    if (changed.length) {
      await audit(req.user!, { action: 'SETTINGS_CHANGED', targetType: 'PlatformSettings', details: changed.join('; ').slice(0, 2000) });
    }
    return ApiResponse.success(res, 'Settings saved', settings);
  }

  static async announce(req: AuthenticatedRequest, res: Response) {
    const { title, body, audience } = req.body;
    const people = await UserModel.find({
      role: audience === 'ALL' ? { $in: ['CUSTOMER', 'MECHANIC'] } : audience, accountStatus: 'ACTIVE',
    }).distinct('_id');
    await audit(req.user!, { action: 'ANNOUNCEMENT_SENT', targetType: 'User', details: `${audience}: ${title}` });
    // Continues after the answer, because it can take a while for many people
    void (async () => {
      for (const id of people) await NotificationService.sendToUser({ userId: id.toString(), title, body, type: 'ANNOUNCEMENT' });
    })();
    return ApiResponse.success(res, `Sent to ${people.length} people`);
  }

  // ----- Staff and audit log -----

  static async listStaff(_req: AuthenticatedRequest, res: Response) {
    const staff = await UserModel.find({ role: 'ADMIN', accountStatus: { $ne: 'DELETED' } }).select('name email phone adminRole accountStatus createdAt').sort({ name: 1 });
    return ApiResponse.success(res, 'Staff', { staff, roles: ROLE_PERMISSIONS, permissions: PERMISSIONS });
  }

  static async listOfficers(_req: AuthenticatedRequest, res: Response) {
    const roles = ADMIN_ROLES.filter((role) => ROLE_PERMISSIONS[role].includes('tickets.manage'));
    return ApiResponse.success(
      res, 'Support staff', await UserModel.find({ role: 'ADMIN', accountStatus: 'ACTIVE', adminRole: { $in: roles } }).select('name')
    );
  }

  static async createStaff(req: AuthenticatedRequest, res: Response) {
    const { password, ...data } = req.body;
    if (await UserModel.exists({ email: data.email })) throw new HttpError(409, 'This email address is already in use');
    const user = await UserModel.create({ ...data, role: 'ADMIN', emailVerified: true, passwordHash: await hashPassword(password) });
    await audit(req.user!, { action: 'STAFF_CREATED', targetType: 'User', targetId: user._id.toString(), details: `${user.name}: ${user.adminRole}` });
    return ApiResponse.success(res, 'Staff member added', user, 201);
  }

  static async updateStaff(req: AuthenticatedRequest, res: Response) {
    if (req.params.id === req.user!.id) throw new HttpError(409, 'You cannot change your own role or access');
    const { adminRole, active } = req.body;
    const user = await UserModel.findOneAndUpdate(
      { _id: req.params.id, role: 'ADMIN' },
      { ...(adminRole && { adminRole }), ...(active !== undefined && { accountStatus: active ? 'ACTIVE' : 'SUSPENDED' }) },
      { new: true }
    );
    if (!user) throw new HttpError(404, 'Staff member not found');
    await endSessions(req.params.id);
    await audit(req.user!, {
      action: 'STAFF_CHANGED', targetType: 'User', targetId: req.params.id, details: `${user.name}: ${user.adminRole}, ${user.accountStatus}`,
    });
    return ApiResponse.success(res, 'Staff member saved', user);
  }

  static async listLogs(req: AuthenticatedRequest, res: Response) {
    const text = query(req, 'q');
    const filter = { ...chosenPeriod(req), ...(text && { $or: [{ action: contains(text) }, { details: contains(text) }, { targetId: text }] }) };
    return ApiResponse.success(res, 'Audit log', await paged(ActivityLogModel, filter, req, (find) => find.populate('actorId', 'name email')));
  }

  static async verifyLogs(_req: AuthenticatedRequest, res: Response) {
    return ApiResponse.success(res, 'Audit log checked', await verifyAuditLog());
  }

  // ----- Exports -----

  static async exportTable(req: AuthenticatedRequest, res: Response) {
    const exports: Record<string, { permission: Permission; build: () => Promise<Table> }> = {
      customers: {
        permission: 'customers.read',
        build: async () => ({
          name: 'Customers',
          columns: ['Name', 'Email', 'Phone', 'Status', 'Registered'],
          rows: (await UserModel.find(peopleFilter(req, 'CUSTOMER')).sort({ createdAt: -1 }).limit(MAX_EXPORT).lean()).map((u) => [
            u.name, u.email, u.phone, u.accountStatus, u.createdAt,
          ]),
        }),
      },
      mechanics: {
        permission: 'mechanics.read',
        build: async () => ({
          name: 'Mechanics',
          columns: ['Name', 'Email', 'Phone', 'Workshop', 'Verification', 'Status', 'Rating', 'Reviews', 'Jobs', 'Registered'],
          rows: (await UserModel.find(peopleFilter(req, 'MECHANIC')).sort({ createdAt: -1 }).limit(MAX_EXPORT).lean()).map((u) => [
            u.name, u.email, u.phone, u.workshopName, u.verificationStatus, u.accountStatus, u.avgRating, u.totalReviews, u.completedJobs, u.createdAt,
          ]),
        }),
      },
      requests: {
        permission: 'requests.read',
        build: async () => ({
          name: 'Requests',
          columns: ['Number', 'Created', 'Status', 'Category', 'Car', 'Area', 'Customer', 'Mechanic', 'Offered', 'First price', 'Agreed price'],
          rows: (
            await ServiceRequestModel.find(await requestFilter(req)).select('-mediaUrls')
              .populate('customerId', 'name').populate('assignedMechanicId', 'name').sort({ createdAt: -1 }).limit(MAX_EXPORT).lean()
          ).map((r: any) => [
            r.requestNumber, r.createdAt, r.status, r.serviceCategory, r.carModelName, r.area, r.customerId?.name, r.assignedMechanicId?.name,
            r.offeredBudget, r.originalPrice, r.agreedPrice,
          ]),
        }),
      },
      payments: {
        permission: 'finance.read',
        build: async () => ({
          name: 'Payments',
          columns: [
            'Invoice', 'Created', 'Request', 'Customer', 'Mechanic', 'Status', 'Method', 'Labour', 'Parts', 'Inspection', 'Extra', 'Fee',
            'Total', 'Commission', 'Mechanic net', 'Refund', 'Paid', 'Commission settled',
          ],
          rows: (await PaymentModel.find(await paymentFilter(req)).populate(PAYMENT_POPULATE).sort({ createdAt: -1 }).limit(MAX_EXPORT).lean()).map((p: any) => [
            p.invoiceNumber, p.createdAt, p.requestId?.requestNumber, p.customerId?.name, p.mechanicId?.name, p.status, p.method, p.laborCost,
            p.partsCost, p.inspectionFee, p.additionalCost, p.serviceFee, p.total, p.commission, p.mechanicNet, p.refund?.amount, p.paidAt, p.commissionSettledAt,
          ]),
        }),
      },
      tickets: {
        permission: 'tickets.read',
        build: async () => ({
          name: 'Tickets',
          columns: ['Ticket', 'Created', 'Status', 'Priority', 'Category', 'Subject', 'From', 'About', 'Booking', 'Assigned to', 'Closed'],
          rows: (await ComplaintModel.find(await ticketFilter(req)).populate(TICKET_POPULATE).sort({ createdAt: -1 }).limit(MAX_EXPORT).lean()).map((t: any) => [
            t.ticketNumber, t.createdAt, t.status, t.priority, t.category, t.subject, t.userId?.name, t.aboutUserId?.name, t.requestId?.requestNumber,
            t.assignedTo?.name, t.resolvedAt,
          ]),
        }),
      },
    };
    const chosen = Object.hasOwn(exports, req.params.kind) ? exports[req.params.kind] : null;
    if (!chosen) throw new HttpError(404, 'Not found');
    if (!can(req.user, chosen.permission)) throw new HttpError(403, 'Your role does not include this');
    const table = await chosen.build();
    const isExcel = query(req, 'format') === 'xlsx';
    await audit(req.user!, { action: 'DATA_EXPORTED', targetType: table.name, details: `${table.rows.length} rows, ${isExcel ? 'Excel' : 'CSV'}` });
    const file = isExcel ? await toXlsx(table) : toCsv(table);
    res.set({
      'Content-Type': isExcel ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${req.params.kind}-${new Date().toISOString().slice(0, 10)}.${isExcel ? 'xlsx' : 'csv'}"`,
      'Cache-Control': 'no-store',
    });
    res.send(file);
  }
}
