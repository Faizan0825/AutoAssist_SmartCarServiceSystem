import { Request, Response, Router } from 'express';
import { authenticate } from '../middlewares/auth.middleware.js';
import { addressAt, nearbyPlaces } from '../services/places.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpError, route } from '../utils/httpError.js';

const router = Router();

function position(req: Request): [number, number] {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    throw new HttpError(400, 'A valid lat and lng are needed');
  }
  return [lat, lng];
}

/** Workshops, spare-parts shops and petrol stations near a point, for the app maps. */
router.get(
  '/nearby',
  authenticate,
  route(async (req: Request, res: Response) => ApiResponse.success(res, 'Nearby places', await nearbyPlaces(...position(req))))
);

/** The address at a point the customer chose on the map; null when none is known. */
router.get(
  '/address',
  authenticate,
  route(async (req: Request, res: Response) => ApiResponse.success(res, 'Address', await addressAt(...position(req))))
);

export default router;
