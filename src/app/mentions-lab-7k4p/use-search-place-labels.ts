import { useEffect, useMemo, useState } from 'react';

import type { Location } from '../components/contribute/types';
import { structuredSearchCenterSchema } from '../schemas/structured-search';
import { isLocationIqConfigured, reverseGeocode } from '../services/locationiq';

function pointKey(coordinates: Location['coordinates']) {
  return coordinates.map((coordinate) => coordinate.toFixed(6)).join(',');
}

export function useSearchPlaceLabels(near: string, knownLocations: Location[]) {
  const [labels, setLabels] = useState(() => new Map<string, string>());
  const sourceLabels = useMemo(() => {
    const titles = new Map<string, string>();
    for (const { coordinates, title } of knownLocations) {
      const key = pointKey(coordinates);
      if (!titles.has(key)) titles.set(key, title);
    }
    return titles;
  }, [knownLocations]);
  const center = structuredSearchCenterSchema.safeParse(near).data;
  const key = center && pointKey(center);
  const unresolvedPoint = key && !labels.has(key) && !sourceLabels.has(key) ? key : undefined;

  useEffect(() => {
    if (!unresolvedPoint || !isLocationIqConfigured()) return;
    const coordinates = structuredSearchCenterSchema.parse(unresolvedPoint);
    const controller = new AbortController();
    const point = unresolvedPoint;
    async function load() {
      const title = await reverseGeocode(coordinates, controller);
      if (title && !controller.signal.aborted) {
        setLabels((previous) => previous.has(point) ? previous : new Map(previous).set(point, title));
      }
    }
    const timeout = setTimeout(() => { void load(); }, 500);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [unresolvedPoint]);

  function rememberPlace(point: string, title: string) {
    const coordinates = structuredSearchCenterSchema.parse(point);
    setLabels((previous) => new Map(previous).set(pointKey(coordinates), title));
  }

  function placeLabel(point: string, format: 'full' | 'short' = 'full') {
    const coordinates = structuredSearchCenterSchema.safeParse(point).data;
    if (!coordinates) return;
    const key = pointKey(coordinates);
    const title = labels.get(key) ?? sourceLabels.get(key);
    if (!title) return coordinates.map((value) => value.toFixed(5)).join(', ');
    return format === 'short' ? title.split(',', 1)[0].trim() || title : title;
  }

  return { placeLabel, rememberPlace };
}
