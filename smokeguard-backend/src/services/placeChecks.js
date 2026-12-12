import { BuildingRepository } from '../repositories/BuildingRepository.js';

const buildingRepo = new BuildingRepository();

const createError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

// Devices and gateways sit on a real floor of a building of the same customer.
export const ensurePlace = async ({ buildingId, floor }, universityId) => {
  if (buildingId == null) {
    if (floor != null) throw createError('floor needs a buildingId', 400);
    return;
  }
  const building = await buildingRepo.findById(buildingId);
  if (!building || building.universityId !== universityId) {
    throw createError('Building does not belong to this university', 400);
  }
  if (floor == null) throw createError('floor is required with buildingId', 400);
  if (floor > building.floors) {
    throw createError(`${building.name} only has ${building.floors} floors`, 400);
  }
};
