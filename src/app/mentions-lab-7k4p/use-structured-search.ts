import { useEffect, useRef, useState } from 'react';

import environment from '../environment';
import {
  structuredSearchErrorSchema,
  type StructuredSearchResponse,
  structuredSearchResponseSchema,
} from '../schemas/structured-search';

import { translateQuery } from './translate-query';

export const searchFields = [
  ['all', 'Усі поля'], ['surname', 'Прізвище'], ['given_name', 'Ім’я'],
  ['middle_name', 'По батькові'], ['role', 'Роль'], ['relationship', 'Родинний зв’язок'],
  ['note', 'Примітка'], ['attributes', 'Інші відомості'], ['table', 'Назва або код таблиці'],
  ['date', 'Дата згадки'],
] as const;

const defaults = { query: '', field: 'all', role: '', locale: '', table_id: '', year_from: '', year_to: '' };
type SearchDraft = typeof defaults;
type SearchControl = keyof SearchDraft;
const controls = Object.keys(defaults).filter((key): key is SearchControl => Object.hasOwn(defaults, key));
const unavailable = 'Пошук тимчасово недоступний.';
const debounceMs = 400;

interface SearchRequest {
  draft: SearchDraft;
  page: number;
}

interface SearchOutcome {
  request: SearchRequest;
  result?: StructuredSearchResponse;
  error?: string;
}

function isYear(value: string) {
  return value === '' || /^(?:1\d{3}|20\d{2})$/u.test(value);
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

function readSearch(raw: string): SearchRequest {
  const parameters = new URLSearchParams(raw);
  const draft = { ...defaults };
  for (const key of controls) draft[key] = (parameters.get(key) ?? defaults[key]).slice(0, 200);
  draft.query = draft.query.trim();
  if (searchFields.every(([field]) => field !== draft.field)) draft.field = defaults.field;
  if (!['uk', 'ru', 'pl'].includes(draft.locale)) draft.locale = '';
  if (!isYear(draft.year_from)) draft.year_from = '';
  if (!isYear(draft.year_to)) draft.year_to = '';
  if (draft.year_from && draft.year_to && draft.year_from > draft.year_to) draft.year_to = '';
  const page = Number(parameters.get('page'));
  return { draft, page: Number.isSafeInteger(page) && page >= 1 && page <= 500 ? page : 1 };
}

function normalizedDraft(draft: SearchDraft) {
  return { ...draft, query: draft.query.trim() };
}

async function fetchSearch({ draft, page }: SearchRequest, signal: AbortSignal) {
  const url = new URL('/api/mentions-lab-7k4p/search', environment.NEXT_PUBLIC_API_SITE || globalThis.location.origin);
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      q: draft.query.trim() || undefined,
      translations: draft.field === 'date' ? undefined : translateQuery(draft.query.trim()),
      field: draft.field === 'all' ? undefined : draft.field,
      role: draft.role || undefined,
      locale: draft.locale || undefined,
      table_id: draft.table_id || undefined,
      from: draft.year_from ? Number(draft.year_from) : undefined,
      to: draft.year_to ? Number(draft.year_to) : undefined,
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

export function useStructuredSearch(initialParameters: string) {
  const [request, setRequest] = useState(() => readSearch(initialParameters));
  const [draft, setDraft] = useState(request.draft);
  const [outcome, setOutcome] = useState<SearchOutcome>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const inFlight = useRef<AbortController>(undefined);

  useEffect(() => {
    function restoreSearch() {
      clearTimeout(timer.current);
      inFlight.current?.abort();
      const next = readSearch(globalThis.location.search);
      setDraft(next.draft);
      setRequest(next);
    }
    globalThis.addEventListener('popstate', restoreSearch);
    return () => {
      globalThis.removeEventListener('popstate', restoreSearch);
      clearTimeout(timer.current);
    };
  }, []);

  useEffect(() => {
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
  }, [request]);

  function commit(nextDraft: SearchDraft, page = 1, mode: 'replace' | 'push' = 'replace', shouldRetry = false) {
    clearTimeout(timer.current);
    const next = normalizedDraft(nextDraft);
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
    setRequest({ draft: next, page });
  }

  function change(key: SearchControl, value: string) {
    const next = { ...draft, [key]: value };
    setDraft(next);
    clearTimeout(timer.current);
    if (validateYears(next).message) return;
    const normalized = normalizedDraft(next);
    const currentLocation = globalThis.location.href;
    const committed = readSearch(globalThis.location.search).draft;
    if (controls.every((control) => normalized[control] === committed[control])) return;
    timer.current = setTimeout(() => {
      if (globalThis.location.href === currentLocation) commit(next);
    }, debounceMs);
  }

  const validation = validateYears(draft);
  const normalized = normalizedDraft(draft);
  const hasDraftChanges = controls.some((key) => normalized[key] !== request.draft[key]);
  return {
    draft, change, validation,
    result: outcome?.result,
    error: !hasDraftChanges && outcome?.request === request ? outcome.error : undefined,
    pending: outcome?.request !== request || (!validation.message && hasDraftChanges),
    search: () => { if (!validation.message) commit(draft, 1, 'replace', Boolean(outcome?.error)); },
    paginate: (page: number) => { commit(request.draft, page, 'push'); },
  };
}
