import { DEFAULT_AREAS, DEFAULT_CATEGORIES } from '../config/defaultCatalog.js';
import { IServiceArea, ServiceAreaModel } from '../models/serviceArea.model.js';
import { ServiceCategoryModel } from '../models/serviceCategory.model.js';
import { HttpError } from '../utils/httpError.js';
import { setCategoryNames } from '../utils/wording.js';
import { haversineDistanceKm } from '../utils/distance.js';

/** Creates the default categories and areas in an empty database and loads the category names. */
export async function prepareCatalog(): Promise<void> {
  if (!(await ServiceCategoryModel.exists({}))) await ServiceCategoryModel.insertMany(DEFAULT_CATEGORIES);
  if (!(await ServiceAreaModel.exists({}))) await ServiceAreaModel.insertMany(DEFAULT_AREAS);
  await reloadCategoryNames();
}

export async function reloadCategoryNames(): Promise<void> {
  const categories = await ServiceCategoryModel.find().select('key name').lean();
  setCategoryNames(Object.fromEntries(categories.map((c) => [c.key, c.name])));
}

export async function findCategory(key: string) {
  const category = await ServiceCategoryModel.findOne({ key, isActive: true }).lean();
  if (!category) throw new HttpError(400, 'Please choose the type of problem');
  return category;
}

/** The closest active area that covers this position. */
export async function findArea(coordinates: number[]): Promise<IServiceArea | null> {
  const areas = await ServiceAreaModel.find({ isActive: true }).lean();
  return (
    (areas as unknown as IServiceArea[])
      .map((area) => ({ area, distance: haversineDistanceKm(area.center, coordinates) }))
      .filter(({ area, distance }) => distance <= area.coverageKm)
      .sort((a, b) => a.distance - b.distance)[0]?.area || null
  );
}
