import { getSettings } from '../models/platformSettings.model.js';
import { IServiceRequest, ServiceRequestModel } from '../models/serviceRequest.model.js';
import { IUser, UserModel } from '../models/user.model.js';
import { categoryName, rupees } from '../utils/wording.js';
import { findArea } from './catalog.service.js';
import { emitSocketEvent, notify } from './notification.service.js';
import { distanceBetween, idOf, MATCH_FIELDS, suits } from './requestAccess.service.js';

const ENOUGH_MECHANICS = 3;
const MOST_NOTIFIED = 50;

/**
 * Finds approved, available mechanics for this kind of repair. The search starts close by and widens until three
 * are found or the area's limit is reached.
 */
export async function matchMechanics(request: IServiceRequest) {
  const settings = await getSettings();
  const position = request.location?.coordinates;
  const area = position?.length === 2 ? await findArea(position) : null;
  const start = request.maxRadiusKm || area?.matchRadiusKm || settings.defaultRadiusKm;
  const limit = Math.max(start, area?.maxMatchRadiusKm || settings.defaultRadiusKm);

  const customer = await UserModel.findById(idOf(request.customerId)).select('blockedUserIds').lean();
  const mechanics = (await UserModel.find({
    role: 'MECHANIC',
    isApproved: true,
    isAvailable: true,
    accountStatus: 'ACTIVE',
    activeJobs: { $lt: settings.maxActiveJobs },
    _id: { $nin: customer?.blockedUserIds || [] },
    ...(position?.length === 2 ? { location: { $geoWithin: { $centerSphere: [position, limit / 6371] } } } : {}),
  })
    .select(MATCH_FIELDS)
    .lean()) as unknown as IUser[];

  let radiusKm = start;
  let found = mechanics.filter((mechanic) => suits(mechanic, request, radiusKm));
  while (found.length < ENOUGH_MECHANICS && radiusKm < limit) {
    radiusKm = Math.min(limit, radiusKm * 2);
    found = mechanics.filter((mechanic) => suits(mechanic, request, radiusKm));
  }
  return {
    radiusKm,
    mechanics: found
      .map((mechanic) => ({ mechanic, distanceKm: distanceBetween(request, mechanic) }))
      .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0))
      .slice(0, MOST_NOTIFIED),
  };
}

/** Sends an open request to the matching mechanics and returns how many were told. */
export async function broadcastRequest(request: IServiceRequest): Promise<number> {
  const { mechanics, radiusKm } = await matchMechanics(request);
  // Mechanics in the wider circle must be able to open the request too
  await ServiceRequestModel.updateOne(
    { _id: request._id },
    { maxRadiusKm: radiusKm, mechanicsNotified: mechanics.length }
  );
  request.maxRadiusKm = radiusKm;
  request.mechanicsNotified = mechanics.length;

  const requestId = request._id.toString();
  if (mechanics.length) {
    // Only a signal: the details are loaded through the API, which hides what mechanics may not see yet
    emitSocketEvent(mechanics.map(({ mechanic }) => `user_${mechanic._id}`), 'new_bidding_request', { requestId });
  }
  await Promise.all(
    mechanics.map(({ mechanic, distanceKm }) =>
      notify(
        mechanic._id,
        request.isEmergency ? 'emergencyRequest' : 'newRequest',
        {
          details: [
            request.carModelName,
            categoryName(request.serviceCategory),
            distanceKm !== undefined && `${distanceKm} km`,
            request.offeredBudget && rupees(request.offeredBudget),
          ]
            .filter(Boolean)
            .join(' · '),
        },
        { requestId }
      )
    )
  );
  return mechanics.length;
}
