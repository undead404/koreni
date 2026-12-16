import { uniqBy } from 'es-toolkit';
import { X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { type KeyboardEvent, useId, useRef, useState } from 'react';

import type { Location } from '../components/contribute/types';
import { useLocationSearch } from '../components/contribute/use-location-search';
import { structuredSearchCenterSchema } from '../schemas/structured-search';

import styles from './structured-search.module.css';

const LocationPicker = dynamic(() => import('../components/contribute/location-picker'), {
  ssr: false,
  loading: () => <p role="status">Завантажуємо мапу…</p>,
});
interface GeoFilterProperties {
  knownLocations: Location[];
  near: string;
  radius: string;
  radiusMeters?: number;
  showRadiusError: boolean;
  onCenterChange: (value: string) => void;
  onRadiusChange: (value: string) => void;
  onRadiusBlur: () => void;
  onClear: () => void;
}

export default function GeoFilter({
  knownLocations, near, radius, radiusMeters, showRadiusError, onCenterChange, onRadiusChange, onRadiusBlur, onClear,
}: GeoFilterProperties) {
  const placeId = useId();
  const listId = useId();
  const mapId = useId();
  const radiusId = useId();
  const radiusUnitId = useId();
  const radiusErrorId = useId();
  const placeInput = useRef<HTMLInputElement>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const [showMap, setShowMap] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState<{ point: string; title: string }>();
  const { query, setQuery, results, isLoading, isRemoteUnavailable } = useLocationSearch(knownLocations);
  const localPlaces = results.filter((place) => place.origin === 'local');
  const remotePlaces = results.filter((place) => place.origin === 'remote');
  const suggestions = [
    ...uniqBy(localPlaces, (place) => place.coordinates.join(',')).slice(0, 5),
    ...remotePlaces,
  ];
  const center = structuredSearchCenterSchema.safeParse(near);
  const selectedLabel = selectedPlace?.point === near
    ? selectedPlace.title
    : center.data?.map((coordinate) => coordinate.toFixed(5)).join(', ');
  const isLookingUp = showSuggestions && Boolean(query.trim());
  const hasOptions = isLookingUp && suggestions.length > 0;
  const activeOption = hasOptions ? suggestions[focusedIndex] : undefined;
  const lookupStatus = isLoading ? 'Шукаємо місце…' : isRemoteUnavailable
    ? 'Пошук в інших місцях тимчасово недоступний. Спробуйте обрати точку на мапі.'
    : 'Місць не знайдено. Спробуйте обрати точку на мапі.';

  function closeSuggestions() {
    setShowSuggestions(false);
    setFocusedIndex(-1);
    if (selectedLabel) setQuery('');
  }

  function selectCenter(point: string, title?: string) {
    const parsed = structuredSearchCenterSchema.safeParse(point);
    if (!parsed.success) return;
    const value = parsed.data.map((coordinate) => coordinate.toFixed(6)).join(',');
    setSelectedPlace(title ? { point: value, title } : undefined);
    setQuery('');
    closeSuggestions();
    onCenterChange(value);
  }

  function onSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (showSuggestions && event.key === 'Escape') {
      event.preventDefault();
      closeSuggestions();
      return;
    }
    if (!query.trim()) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setShowSuggestions(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setFocusedIndex((index) => Math.max(-1, Math.min(index + step, suggestions.length - 1)));
    } else if (showSuggestions && event.key === 'Enter') {
      event.preventDefault();
      if (activeOption) selectCenter(activeOption.coordinates.join(','), activeOption.title);
    }
  }

  function clearSelection() {
    setSelectedPlace(undefined);
    setQuery('');
    closeSuggestions();
    onClear();
    placeInput.current?.focus();
  }

  return (
    <fieldset className={styles.filterGroup}>
      <legend>Місце</legend>
      <div className={styles.geoControls}>
        <div className={styles.placeSearch} onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) closeSuggestions();
        }}>
          <label htmlFor={placeId}>Знайти населений пункт</label>
          <div className={styles.placeControl}>
            <input
              id={placeId}
              ref={placeInput}
              type="text"
              role="combobox"
              autoComplete="off"
              aria-autocomplete="list"
              aria-expanded={hasOptions}
              aria-controls={hasOptions ? listId : undefined}
              aria-activedescendant={activeOption ? `${listId}-${focusedIndex}` : undefined}
              value={showSuggestions ? query : selectedLabel ?? query}
              title={showSuggestions ? undefined : selectedLabel}
              onFocus={(event) => {
                if (selectedLabel) event.currentTarget.select();
                else setShowSuggestions(true);
              }}
              onClick={(event) => {
                if (selectedLabel && !showSuggestions) event.currentTarget.select();
              }}
              onChange={(event) => {
                setQuery(event.currentTarget.value);
                setShowSuggestions(true);
                setFocusedIndex(-1);
              }}
              onKeyDown={onSearchKeyDown}
            />
            {center.success && (
              <button
                className={styles.placeClear}
                type="button"
                aria-label="Очистити місце"
                title="Очистити місце"
                onClick={clearSelection}
              >
                <X size={16} aria-hidden="true" />
              </button>
            )}
          </div>
          {hasOptions && (
            <div id={listId} role="listbox" aria-label="Населені пункти" className={styles.placeOptions}>
              {suggestions.map((place, index) => (
                <button
                  key={place.origin + place.coordinates.join(',') + place.title}
                  id={`${listId}-${index}`}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={index === focusedIndex}
                  onMouseDown={(event) => { event.preventDefault(); }}
                  onClick={() => { selectCenter(place.coordinates.join(','), place.title); }}
                >
                  {place.title}{place.origin === 'local' && ' (місце джерела)'}
                </button>
              ))}
            </div>
          )}
          {isLookingUp && !hasOptions && (
            <p role="status" className={styles.placeStatus}>{lookupStatus}</p>
          )}
        </div>
        <div className={styles.radiusField}>
          <label htmlFor={radiusId}>Радіус</label>
          <div className={styles.radiusControl}>
            <input
              id={radiusId}
              name="radius"
              type="text"
              inputMode="numeric"
              value={radius}
              aria-invalid={showRadiusError}
              aria-describedby={showRadiusError ? `${radiusUnitId} ${radiusErrorId}` : radiusUnitId}
              onChange={(event) => { onRadiusChange(event.currentTarget.value); }}
              onBlur={onRadiusBlur}
            />
            <span id={radiusUnitId} className={styles.radiusUnit}>км</span>
          </div>
        </div>
        <button type="button" aria-expanded={showMap} aria-controls={mapId} onClick={() => { setShowMap(!showMap); }}>
          {showMap ? 'Згорнути мапу' : 'Обрати на мапі'}
        </button>
        {showRadiusError && <p id={radiusErrorId} className={styles.radiusError} role="alert">Введіть ціле число від 1 до 500.</p>}
      </div>
      <div id={mapId} hidden={!showMap}>
        {showMap && (
          <>
            <p className={styles.mapHint}>
              {center.success
                ? 'Перетягніть маркер або натисніть на іншу точку мапи, щоб змінити центр пошуку.'
                : 'Натисніть на потрібну точку мапи, щоб поставити маркер.'}
            </p>
            <div className={styles.geoMap}>
              <LocationPicker
                value={near}
                onChange={selectCenter}
                radiusMeters={radiusMeters}
              />
            </div>
          </>
        )}
      </div>
    </fieldset>
  );
}
