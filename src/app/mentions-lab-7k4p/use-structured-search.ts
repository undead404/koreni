import { usePostHog } from 'posthog-js/react';
import { useEffect, useMemo, useRef, useState } from 'react';

import environment from '../environment';
import {
  structuredSearchCenterSchema,
  structuredSearchErrorSchema,
  structuredSearchRadiusSchema,
  type StructuredSearchResponse,
  structuredSearchResponseSchema,
} from '../schemas/structured-search';
import type { SourceLocation } from '../services/map-points';

import { isYear, normalizeSearchYears } from './search-years';
import { translateQuery } from './translate-query';

export const searchFields = [
  ['all', 'Усі поля'], ['surname', 'Прізвище'], ['given_name', 'Ім’я'],
  ['middle_name', 'По батькові'], ['role', 'Роль'], ['relationship', 'Родинний зв’язок'],
  ['note', 'Примітка'], ['attributes', 'Інші відомості'], ['table', 'Назва або код таблиці'],
  ['date', 'Дата згадки'],
] as const;

const defaults = {
  query: '', field: 'all', role: '', locale: '', table_id: '', year_from: '', year_to: '', near: '', radius: '50',
};
type SearchDraft = typeof defaults;
type SearchControl = keyof SearchDraft;
export type SearchFilter = Exclude<SearchControl, 'query' | 'year_from' | 'year_to' | 'radius'> | 'years';
const controls = Object.keys(defaults).filter((key): key is SearchControl => Object.hasOwn(defaults, key));
const unavailable = 'Пошук тимчасово недоступний.';
const debounceMs = 400;
const radians = Math.PI / 180;
const titles = new Intl.Collator('uk-UA');

interface SearchRequest {
  action: 'search_performed' | 'search_paginated' | 'search_retried';
  draft: SearchDraft;
  page: number;
}

interface SearchOutcome {
  request: SearchRequest;
  result?: StructuredSearchResponse;
  error?: string;
}

function validateYears(draft: SearchDraft) {
  const isFromInvalid = !isYear(draft.year_from);
  const isToInvalid = !isYear(draft.year_to);
  if (isFromInvalid || isToInvalid) return { isFromInvalid, isToInvalid, message: 'Введіть рік від 1000 до 2099.' };
  if (draft.year_to && draft.year_from > draft.year_to) {
    return { isFromInvalid: true, isToInvalid: true, message: 'Початковий рік має бути не пізніше кінцевого.' };
  }
  return { isFromInvalid: false, isToInvalid: false, message: '' };
}

function isInvalidRadius(draft: SearchDraft) {
  return !structuredSearchRadiusSchema.safeParse(draft.radius).success;
}

function readSearch(raw: string): SearchRequest {
  const parameters = new URLSearchParams(raw);
  const draft = { ...defaults };
  for (const key of controls) draft[key] = (parameters.get(key) ?? defaults[key]).slice(0, 200);
  draft.query = draft.query.trim();
  if (searchFields.every(([field]) => field !== draft.field)) draft.field = defaults.field;
  if (!['uk', 'ru', 'pl'].includes(draft.locale)) draft.locale = '';
  const years = normalizeSearchYears(draft.year_from, draft.year_to);
  draft.year_from = years.yearFrom;
  draft.year_to = years.yearTo;
  if (!structuredSearchCenterSchema.safeParse(draft.near).success || !structuredSearchRadiusSchema.safeParse(draft.radius).success) {
    draft.near = '';
    draft.radius = defaults.radius;
  }
  const page = Number(parameters.get('page'));
  return { action: 'search_performed', draft, page: Number.isSafeInteger(page) && page >= 1 && page <= 500 ? page : 1 };
}

function normalizedDraft(draft: SearchDraft, applied: SearchDraft) {
  const { near, radius } = isInvalidRadius(draft) ? applied : draft;
  return { ...draft, query: draft.query.trim(), near, radius: near ? radius : defaults.radius };
}

function distanceKm([lat, lng]: [number, number], [tableLat, tableLng]: [number, number]) {
  const latitude = Math.sin((tableLat - lat) * radians / 2);
  const longitude = Math.sin((tableLng - lng) * radians / 2);
  const arc = latitude ** 2 + Math.cos(lat * radians) * Math.cos(tableLat * radians) * longitude ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, arc)));
}

function searchProperties({ draft, page }: SearchRequest) {
  return {
    search_surface: 'mentions_lab',
    query: draft.query,
    query_length: draft.query.length,
    translations: draft.field === 'date' ? undefined : translateQuery(draft.query),
    field: draft.field,
    role: draft.role,
    locale: draft.locale,
    filter_table_id: draft.table_id,
    year_from: draft.year_from,
    year_to: draft.year_to,
    near: draft.near,
    radius_km: draft.near ? Number(draft.radius) : undefined,
    page,
  };
}

async function fetchSearch({ draft, page }: SearchRequest, signal: AbortSignal) {
  const url = new URL('/api/mentions-lab-7k4p/search', environment.NEXT_PUBLIC_API_SITE || globalThis.location.origin);
  const center = structuredSearchCenterSchema.safeParse(draft.near);
  const radius = structuredSearchRadiusSchema.safeParse(draft.radius);
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      q: draft.query,
      translations: draft.field === 'date' ? undefined : translateQuery(draft.query),
      field: draft.field === 'all' ? undefined : draft.field,
      role: draft.role || undefined,
      locale: draft.locale || undefined,
      table_id: draft.table_id || undefined,
      from: draft.year_from ? Number(draft.year_from) : undefined,
      to: draft.year_to ? Number(draft.year_to) : undefined,
      geo: center.success && radius.success
        ? { lat: center.data[0], lng: center.data[1], radiusKm: radius.data }
        : undefined,
      page,
    }),
    signal,
  });
  if (response.status === 429) throw new Error('Забагато запитів. Зачекайте хвилину й спробуйте знову.');
  const data: unknown = await response.json();
  if (!response.ok) {
    const failure = structuredSearchErrorSchema.safeParse(data);
    throw new Error(failure.success ? failure.data.error : unavailable);
  }
  return structuredSearchResponseSchema.parse(data);
}

export function useStructuredSearch(initialParameters: string, sourceLocations: SourceLocation[]) {
  const posthog = usePostHog();
  const trackedRequest = useRef<SearchRequest>(undefined);
  const [request, setRequest] = useState(() => readSearch(initialParameters));
  const [draft, setDraft] = useState(request.draft);
  const [outcome, setOutcome] = useState<SearchOutcome>();
  const [hasValidatedRadius, setHasValidatedRadius] = useState(false);
  const [removedTable, setRemovedTable] = useState<string>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const inFlight = useRef<AbortController>(undefined);

  useEffect(() => {
    function restoreSearch() {
      clearTimeout(timer.current);
      inFlight.current?.abort();
      const next = readSearch(globalThis.location.search);
      setDraft(next.draft);
      setRequest(next);
      setHasValidatedRadius(false);
      setRemovedTable(undefined);
    }
    globalThis.addEventListener('popstate', restoreSearch);
    return () => {
      globalThis.removeEventListener('popstate', restoreSearch);
      clearTimeout(timer.current);
    };
  }, []);

  useEffect(() => {
    if (!request.draft.query) return;
    if (trackedRequest.current !== request) {
      trackedRequest.current = request;
      posthog.capture(request.action, searchProperties(request));
    }
    const controller = new AbortController();
    inFlight.current = controller;
    async function load() {
      try {
        const result = await fetchSearch(request, controller.signal);
        if (!controller.signal.aborted) setOutcome({ request, result });
      } catch (error) {
        if (!controller.signal.aborted) {
          setOutcome({ request, error: error instanceof Error && error.name === 'Error' ? error.message : unavailable });
        }
      }
    }
    void load();
    return () => { controller.abort(); };
  }, [request, posthog]);

  const trackedOutcome = useRef<SearchOutcome>(undefined);
  useEffect(() => {
    if (!outcome || outcome.request !== request || trackedOutcome.current === outcome) return;
    trackedOutcome.current = outcome;
    const properties = { ...searchProperties(request), action: request.action };
    if (outcome.result) {
      posthog.capture('search_results_returned', { ...properties, results_count: outcome.result.total });
    } else {
      posthog.capture('search_failed', { ...properties, error_message: outcome.error });
    }
  }, [outcome, posthog, request]);

  function commit(candidate: SearchDraft, page = 1, mode: 'replace' | 'push' = 'replace', shouldRetry = false) {
    clearTimeout(timer.current);
    let next = candidate;
    const hasChangedArea = next.near !== request.draft.near || Number(next.radius) !== Number(request.draft.radius);
    if (hasChangedArea || next.table_id !== request.draft.table_id) setRemovedTable(undefined);
    if (hasChangedArea && next.near && next.table_id) {
      const center = structuredSearchCenterSchema.safeParse(next.near);
      const table = sourceLocations.find(({ id }) => id === candidate.table_id);
      if (table && center.success && distanceKm(center.data, table.coordinates) > Number(next.radius)) {
        next = { ...next, table_id: '' };
        setDraft((current) => ({ ...current, table_id: '' }));
        setRemovedTable(table.title);
      }
    }
    const url = new URL(globalThis.location.href);
    for (const key of controls) {
      if (next[key] === defaults[key]) url.searchParams.delete(key);
      else url.searchParams.set(key, next[key]);
    }
    if (page === 1) url.searchParams.delete('page');
    else url.searchParams.set('page', String(page));
    if (!shouldRetry && url.href === globalThis.location.href) return;
    inFlight.current?.abort();
    if (url.href !== globalThis.location.href) {
      if (mode === 'push') globalThis.history.pushState(null, '', url);
      else globalThis.history.replaceState(null, '', url);
    }
    const action = mode === 'push' ? 'search_paginated' : 'search_performed';
    setRequest({ draft: next, page, action: shouldRetry ? 'search_retried' : action });
  }

  function change(key: SearchControl, value: string) {
    const next = { ...draft, [key]: value };
    setDraft(next);
    if (key === 'radius' || key === 'near') setHasValidatedRadius(false);
    clearTimeout(timer.current);
    const hasYearError = Boolean(validateYears(next).message);
    const normalized = normalizedDraft(next, request.draft);
    if (key === 'query' && !normalized.query) {
      commit(hasYearError ? { ...request.draft, query: '' } : normalized);
      return;
    }
    if (hasYearError) return;
    const currentLocation = globalThis.location.href;
    const committed = readSearch(globalThis.location.search).draft;
    if (controls.every((control) => normalized[control] === committed[control])) return;
    timer.current = setTimeout(() => {
      if (globalThis.location.href === currentLocation) commit(normalized);
    }, debounceMs);
  }

  function clearFilters(filter?: SearchFilter) {
    let cleared: Partial<SearchDraft> = defaults;
    if (filter === 'near') cleared = { near: defaults.near, radius: defaults.radius };
    else if (filter === 'years') cleared = { year_from: defaults.year_from, year_to: defaults.year_to };
    else if (filter) cleared = { [filter]: defaults[filter] };
    const next = { ...draft, ...cleared, query: draft.query };
    setDraft(next);
    if (!filter || filter === 'near') setHasValidatedRadius(false);
    commit(validateYears(next).message
      ? { ...request.draft, ...cleared }
      : normalizedDraft(next, request.draft));
  }

  const validation = validateYears(draft);
  const normalized = normalizedDraft(draft, request.draft);
  const radiusMeters = normalized.near && normalized.near === draft.near ? Number(normalized.radius) * 1000 : undefined;
  const nearbyTables = useMemo(() => {
    const center = structuredSearchCenterSchema.safeParse(draft.near);
    if (radiusMeters === undefined || !center.success) return [];
    return sourceLocations.map((table) => ({ table, distance: distanceKm(center.data, table.coordinates) }))
      .filter(({ distance }) => distance * 1000 <= radiusMeters)
      .toSorted((left, right) => left.distance - right.distance || titles.compare(left.table.title, right.table.title))
      .map(({ table }) => table);
  }, [draft.near, radiusMeters, sourceLocations]);
  const hasDraftChanges = controls.some((key) => normalized[key] !== request.draft[key]);
  const hasQuery = Boolean(normalized.query);
  return {
    draft, applied: request.draft, change, clearFilters, validation, radiusMeters, hasQuery, nearbyTables, removedTable,
    showRadiusError: Boolean(draft.near) && hasValidatedRadius && isInvalidRadius(draft),
    validateRadius: () => { setHasValidatedRadius(true); },
    result: hasQuery && request.draft.query ? outcome?.result : undefined,
    trackResultClick: (index: number) => {
      const hit = outcome?.result?.hits[index];
      if (!hit || !outcome.result) return;
      posthog.capture('search_result_clicked', {
        ...searchProperties(outcome.request),
        search_query: outcome.request.draft.query,
        result_position: index,
        table_id: hit.table_id,
        table_title: outcome.result.tables[hit.table_id].title,
        row_id: `${hit.table_id}-${hit.source_row}`,
        source_row: hit.source_row,
        hit_id: hit.id,
      });
    },
    tables: outcome?.result?.tables,
    error: hasQuery && !hasDraftChanges && outcome?.request === request ? outcome.error : undefined,
    pending: hasQuery && ((Boolean(request.draft.query) && outcome?.request !== request) || (!validation.message && hasDraftChanges)),
    search: () => {
      setHasValidatedRadius(true);
      const shouldRetry = outcome?.request === request && Boolean(outcome.error) && !hasDraftChanges && request.page === 1;
      if (!validation.message) commit(normalized, 1, 'replace', shouldRetry);
    },
    paginate: (page: number) => { commit(request.draft, page, 'push'); },
  };
}
