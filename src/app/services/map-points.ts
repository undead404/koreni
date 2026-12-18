import getTablesMetadata from '@koreni/shared/get-tables-metadata';

import combinePoints from '../helpers/combine-points';

const tablesMetadata = await getTablesMetadata();

export const sourceLocations = tablesMetadata.map(({ id, location, title }) => ({
  id,
  coordinates: location,
  title,
}));

export type SourceLocation = (typeof sourceLocations)[number];

const points = sourceLocations.map(({ id, coordinates, title }) => ({
  coordinates,
  linkedRecords: [
    {
      link: `/${id}/1`,
      title,
    },
  ],
}));
const combinedPoints = combinePoints(points);

export default combinedPoints;
