import { useEffect, useState } from 'react';

import { autocomplete, isLocationIqConfigured } from '@/app/services/locationiq';

import type { Location } from './types';

export type LocationResult = Location & { origin: 'local' | 'remote' };

export function useLocationSearch(knownLocations: Location[]) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<LocationResult[]>([]);
  const [remoteStatus, setRemoteStatus] = useState<'loading' | 'available' | 'unavailable'>('available');

  useEffect(() => {
    const term = query.trim();
    if (!term) {
      setResults(
        knownLocations.slice(0, 10).map((l) => ({ ...l, origin: 'local' })),
      );
      setRemoteStatus('available');
      return;
    }

    const normalizedTerm = term.toLowerCase();
    const localLocations = knownLocations
      .filter((location) => location.title.toLowerCase().includes(normalizedTerm))
      .map((l) => ({ ...l, origin: 'local' as const }));

    setResults(localLocations);
    if (!isLocationIqConfigured()) {
      setRemoteStatus('unavailable');
      return;
    }

    const abortController = new AbortController();
    let timeout: ReturnType<typeof setTimeout>;
    setRemoteStatus('loading');
    const debounceTimeout = setTimeout(() => {
      timeout = setTimeout(() => {
        abortController.abort();
        setRemoteStatus('unavailable');
      }, 5000);

      const loadRemoteLocations = async () => {
        try {
          const data = await autocomplete(term, abortController);
          if (abortController.signal.aborted) return;
          if (data === undefined) {
            setRemoteStatus('unavailable');
            return;
          }

          const remoteLocations = data.map((location): LocationResult => ({
            coordinates: [location.lat, location.lon],
            title: location.display_name,
            origin: 'remote',
          }));
          setResults([...localLocations, ...remoteLocations]);
          setRemoteStatus('available');
        } catch {
          if (!abortController.signal.aborted) setRemoteStatus('unavailable');
        } finally {
          clearTimeout(timeout);
        }
      };

      void loadRemoteLocations();
    }, 500);

    return () => {
      abortController.abort();
      clearTimeout(timeout);
      clearTimeout(debounceTimeout);
    };
  }, [knownLocations, query]);

  return {
    query,
    setQuery,
    results,
    isLoading: remoteStatus === 'loading',
    isRemoteUnavailable: remoteStatus === 'unavailable',
  };
}
