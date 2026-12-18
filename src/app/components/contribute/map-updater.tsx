'use client';
import { latLng } from 'leaflet';
import { useEffect } from 'react';
import { useMap } from 'react-leaflet';

const MapUpdater = ({ center, radiusMeters }: { center: [number, number] | null; radiusMeters?: number }) => {
  const map = useMap();
  useEffect(() => {
    if (!center) return;
    if (radiusMeters === undefined) map.flyTo(center, 13);
    else {
      map.fitBounds(latLng(center).toBounds(radiusMeters * 2), { maxZoom: 13, padding: [12, 12] });
    }
  }, [center, map, radiusMeters]);
  return null;
};
export default MapUpdater;
