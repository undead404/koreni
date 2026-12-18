import { uniqBy } from 'es-toolkit';

import { sourceLocations } from './map-points';

const knownLocations = uniqBy(sourceLocations, (point) => point.coordinates.join(','))
  .map(({ coordinates, title }) => ({ coordinates, title }));

export default knownLocations;
