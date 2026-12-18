import type { Marker as LMarker } from 'leaflet';
import { usePostHog } from 'posthog-js/react';
import { memo, useMemo, useRef } from 'react';
import { Circle, MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet';

import { filledIcon } from '@/app/map-icons';

import MapUpdater from './map-updater';
import { coordinatesStringAsTupleSchema } from './schema';

import 'leaflet/dist/leaflet.css';
import styles from './location-picker.module.css';

const MemoizedMarker = memo(function MemoizedMarker({
  position,
  onChange,
}: {
  position: [number, number];
  onChange: (value: string) => void;
}) {
  const markerReference = useRef<LMarker>(null);
  const posthog = usePostHog();
  return (
    <Marker
      icon={filledIcon}
      position={position}
      draggable={true}
      ref={markerReference}
      eventHandlers={{
        dragend: () => {
          const marker = markerReference.current;
          if (marker) {
            const newPos = marker.getLatLng().wrap();
            posthog.capture('location_marker_dragged', {
              coordinates: `${newPos.lat},${newPos.lng}`,
            });
            onChange(`${newPos.lat},${newPos.lng}`);
          }
        },
      }}
    />
  );
});

function MapClickHandler({ onChange }: { onChange: (value: string) => void }) {
  useMapEvents({
    click(event) {
      const { lat, lng } = event.latlng.wrap();
      onChange(`${lat},${lng}`);
    },
  });
  return null;
}

export default function LocationPicker({
  value,
  onChange,
  radiusMeters,
}: {
  value: string;
  onChange: (value: string) => void;
  radiusMeters?: number;
}) {
  const coordinates = useMemo(() => {
    const parsed = coordinatesStringAsTupleSchema.safeParse(value);
    return parsed.success ? parsed.data : null;
  }, [value]);

  return (
    <MapContainer
      center={coordinates || [48.3794, 31.1656]}
      className={styles.map}
      zoom={coordinates ? 13 : 5}
      style={{ height: '100%', width: '100%' }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <MapUpdater center={coordinates} radiusMeters={radiusMeters} />
      <MapClickHandler onChange={onChange} />

      {coordinates && (
        <MemoizedMarker position={coordinates} onChange={onChange} />
      )}
      {coordinates && radiusMeters !== undefined && <Circle center={coordinates} radius={radiusMeters} />}
    </MapContainer>
  );
}
