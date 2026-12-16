import { uniqBy } from 'es-toolkit';

import combinedPoints from './map-points';

export const sourceLocations = combinedPoints.flatMap((point) =>
  point.linkedRecords.map((record) => ({
    coordinates: point.coordinates,
    title: record.title,
  })),
);

const knownLocations = uniqBy(sourceLocations, (point) => point.coordinates.join(','));

export default knownLocations;
