import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import StructuredSearch from './structured-search';

const posthog = vi.hoisted(() => ({ capture: vi.fn() }));
vi.mock('posthog-js/react', () => ({ usePostHog: () => posthog }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(location.search) }));
const environment = vi.hoisted(() => ({
  NEXT_PUBLIC_API_SITE: 'https://koreni.test', NEXT_PUBLIC_LOCATIONIQ_KEY: 'test-key',
}));
vi.mock('../environment', () => ({ default: environment }));
vi.mock('../components/contribute/location-picker', () => ({
  default: ({ value, radiusMeters, onChange }: {
    value: string;
    radiusMeters?: number;
    onChange: (value: string) => void;
  }) => (
    <button type="button" onClick={() => { onChange('48.75,28.08'); }}>
      {value} / {radiusMeters}
    </button>
  ),
}));

const endpoint = 'https://koreni.test/api/mentions-lab-7k4p/search';
const path = '/mentions-lab-7k4p/';
const invitation = 'Можливо, десь тут є і твої корені?';
const koval = { q: 'Koval', translations: { ru: 'ковал', uk: 'ковал' } };
const server = setupServer();
const response = {
  hits: [{
    id: 'record', table_id: 'table', source_row: 2, archive_case: 'Фонд 5', page: '17/34', record_kind: 'mention',
    given_name: 'Іван', surname: 'Коблик', note: 'Заяву зробив Кузьма Рудиця',
    attribute_details: '{"Стан":"Козак"}',
  }],
  tables: { table: { title: 'Кошари', years: [1921], archiveItems: ['Фонд 5'], author: 'Індексатор' } },
  facets: { table_id: { table: 1 } }, page: 1, pages: 1, total: 1, capped: false, elapsed: 1,
};
const blank = { ...response, hits: [], total: 0 };

function openFilters() {
  fireEvent.click(screen.getByRole('button', { name: 'Фільтри' }));
}

beforeAll(() => { server.listen({ onUnhandledFrame: 'error' }); });
beforeEach(() => {
  posthog.capture.mockClear();
  history.replaceState(null, '', path);
  environment.NEXT_PUBLIC_LOCATIONIQ_KEY = 'test-key';
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => { server.close(); });

describe('unlisted structured search', () => {
  it('tracks a failed search and its retry without counting a second search', async () => {
    history.replaceState(null, '', path + '?query=Koval');
    server.use(http.post(endpoint, () => new HttpResponse(null, { status: 429 }), { once: true }),
      http.post(endpoint, () => HttpResponse.json(blank)));
    render(<StructuredSearch knownLocations={[]} />);
    await screen.findByText(/Забагато запитів/u);
    fireEvent.click(screen.getByRole('button', { name: 'Знайти' }));
    await waitFor(() => {
      expect(posthog.capture).toHaveBeenCalledWith('search_results_returned',
        expect.objectContaining({ results_count: 0, action: 'search_retried' }));
    });
    expect(posthog.capture.mock.calls.map(([event]) => event)).toStrictEqual([
      'search_performed', 'search_failed', 'search_retried', 'search_results_returned',
    ]);
  });

  it('finds source locations without a LocationIQ key and reports when broader place search is unavailable', async () => {
    environment.NEXT_PUBLIC_LOCATIONIQ_KEY = '';
    const requests: unknown[] = [];
    server.use(http.post(endpoint, async ({ request }) => {
      requests.push(await request.json());
      return HttpResponse.json(response);
    }));
    render(<StructuredSearch knownLocations={[
      { id: 'lviv', title: 'Львів 1901 – метрична книга', coordinates: [49.84, 24.03] },
      { id: 'kyiv', title: 'Київ 1905 – метрична книга', coordinates: [50.45, 30.52] },
    ]} />);
    openFilters();

    const place = screen.getByRole('combobox', { name: 'Центр пошуку' });
    fireEvent.change(place, { target: { value: 'Львів' } });
    fireEvent.click(await screen.findByRole('option', { name: /Львів 1901 – метрична книга/u }));
    expect(place).toHaveValue('Львів 1901 – метрична книга');
    expect(await screen.findByRole('button', { name: 'Прибрати фільтр «Львів 1901 – метрична книга · 50 км»' })).toBeVisible();
    expect(screen.getByText(invitation)).toBeVisible();
    expect(requests).toStrictEqual([]);

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Koval' } });
    await waitFor(() => {
      expect(requests.at(-1)).toStrictEqual({ ...koval, geo: { lat: 49.84, lng: 24.03, radiusKm: 50 }, page: 1 });
    });

    fireEvent.change(place, { target: { value: 'Інший населений пункт' } });
    expect(await screen.findByText(/Пошук в інших місцях тимчасово недоступний/u)).toBeInTheDocument();
    fireEvent.blur(place, { relatedTarget: screen.getByLabelText('Радіус') });
    expect(place).toHaveValue('Львів 1901 – метрична книга');

    fireEvent.change(place, { target: { value: 'Київ' } });
    expect(await screen.findByRole('option', { name: /Київ 1905 – метрична книга/u })).toBeInTheDocument();
    fireEvent.keyDown(place, { key: 'Escape' });
    expect(place).toHaveValue('Львів 1901 – метрична книга');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(requests).toHaveLength(1);

    fireEvent.change(place, { target: { value: 'Київ' } });
    fireEvent.click(await screen.findByRole('option', { name: /Київ 1905 – метрична книга/u }));
    expect(place).toHaveValue('Київ 1905 – метрична книга');
    await waitFor(() => {
      expect(requests.at(-1)).toStrictEqual({ ...koval, geo: { lat: 50.45, lng: 30.52, radiusKm: 50 }, page: 1 });
    });
  });

  it('lets users choose nearby tables before searching and clears a table when a valid radius excludes it', async () => {
    environment.NEXT_PUBLIC_LOCATIONIQ_KEY = '';
    const requests: unknown[] = [];
    server.use(http.post(endpoint, async ({ request }) => {
      requests.push(await request.json());
      return HttpResponse.json(blank);
    }));
    render(<StructuredSearch knownLocations={[
      { id: 'far', title: 'Вінниця, смерті', coordinates: [49.2, 28.4] },
      { id: 'near', title: 'Шаргород, шлюби', coordinates: [48.75, 28.08] },
      { id: 'middle', title: 'Клекотина, народження', coordinates: [48.95, 28.08] },
      { id: 'near-other', title: 'Шаргород, народження', coordinates: [48.75, 28.08] },
    ]} />);
    openFilters();
    const query = screen.getByRole('searchbox');
    const place = screen.getByRole('combobox', { name: 'Центр пошуку' });
    const table = screen.getByRole('combobox', { name: 'Таблиця' });
    expect(table).toBeDisabled();
    fireEvent.change(place, { target: { value: 'Шаргород' } });
    fireEvent.click(await screen.findByRole('option', { name: /Шаргород, шлюби/u }));

    expect(query).toHaveAccessibleDescription('Щоб знайти згадки в цій зоні, введіть прізвище, ім’я або інший текст.');
    expect(table).toBeEnabled();
    expect(within(table).getAllByRole('option').map((option) => option.textContent)).toStrictEqual([
      'Усі', 'Шаргород, народження', 'Шаргород, шлюби', 'Клекотина, народження',
    ]);
    const tableTitle = screen.getByRole('textbox', { name: 'Фільтр за назвою таблиці' });
    fireEvent.change(tableTitle, { target: { value: ' КЛЕКОТИНА ' } });
    expect(within(table).getAllByRole('option').map((option) => option.textContent)).toStrictEqual([
      'Усі', 'Клекотина, народження',
    ]);
    fireEvent.change(table, { target: { value: 'middle' } });
    await screen.findByRole('button', { name: 'Прибрати фільтр «Таблиця · Клекотина, народження»' });
    expect(requests).toStrictEqual([]);

    fireEvent.change(tableTitle, { target: { value: '' } });
    fireEvent.change(query, { target: { value: 'Koval' } });
    await screen.findByText('Збігів із цими фільтрами немає.');
    expect(requests).toStrictEqual([{ ...koval, table_id: 'middle', geo: { lat: 48.75, lng: 28.08, radiusKm: 50 }, page: 1 }]);
    expect(within(table).getByRole('option', { name: 'Шаргород, шлюби' })).toBeInTheDocument();

    const radius = screen.getByLabelText('Радіус');
    fireEvent.change(radius, { target: { value: '' } });
    fireEvent.blur(radius);
    expect(table).toHaveValue('middle');
    expect(await screen.findByText('Введіть ціле число від 1 до 500.')).toBeVisible();
    fireEvent.change(radius, { target: { value: '5' } });
    expect(table).toHaveValue('middle');
    await screen.findByText('Таблиця «Клекотина, народження» поза зоною пошуку. Фільтр за таблицею скинуто.');
    await waitFor(() => {
      expect(requests).toStrictEqual([
        { ...koval, table_id: 'middle', geo: { lat: 48.75, lng: 28.08, radiusKm: 50 }, page: 1 },
        { ...koval, geo: { lat: 48.75, lng: 28.08, radiusKm: 5 }, page: 1 },
      ]);
    });
    expect(new URLSearchParams(location.search).has('table_id')).toBe(false);
  });

  it('keeps a chosen table when removing a shared center and cancels a queued radius change on Back', async () => {
    environment.NEXT_PUBLIC_LOCATIONIQ_KEY = '';
    history.replaceState(null, '', path + '?near=48.75%2C28.08&table_id=middle');
    history.pushState(null, '', location.href);
    render(<StructuredSearch knownLocations={[
      { id: 'middle', title: 'Клекотина, народження', coordinates: [48.95, 28.08] },
    ]} />);
    // This center has no source table at its exact coordinates.
    openFilters();
    const table = screen.getByRole('combobox', { name: 'Таблиця' });
    expect(table).toHaveValue('middle');
    const radius = screen.getByLabelText('Радіус');
    fireEvent.change(radius, { target: { value: '5' } });
    history.back();
    await waitFor(() => expect(radius).toHaveValue('50'));
    fireEvent.click(screen.getByRole('button', { name: 'Очистити місце' }));
    expect(screen.getByRole('button', { name: 'Прибрати фільтр «Таблиця · Клекотина, народження»' })).toBeVisible();
    expect(location.search).toBe('?table_id=middle');
  });

  it('uses LocationIQ to select a center by keyboard, validates the radius, and clears the filter', async () => {
    const requests: unknown[] = [];
    const placeQueries: (string | null)[] = [];
    history.replaceState(null, '', path + '?query=Koval');
    server.use(
      http.post(endpoint, async ({ request }) => {
        requests.push(await request.json());
        return HttpResponse.json(response);
      }),
      http.get('https://us1.locationiq.com/v1/autocomplete', ({ request }) => {
        const query = new URL(request.url).searchParams.get('q');
        placeQueries.push(query);
        if (query === 'Немає в довіднику') {
          return HttpResponse.json({ error: 'Unable to geocode' }, { status: 404 });
        }
        return HttpResponse.json([{ display_name: 'Шаргород, Україна', lat: '48.75', lon: '28.08', place_id: '1' }]);
      }),
    );
    render(<StructuredSearch knownLocations={[]} />);
    await screen.findByRole('heading', { name: 'Коблик Іван' });
    openFilters();
    expect(screen.queryByLabelText('Радіус')).not.toBeInTheDocument();
    const place = screen.getByRole('combobox', { name: 'Центр пошуку' });

    fireEvent.change(place, { target: { value: 'Шар' } });
    fireEvent.change(place, { target: { value: 'Шаргород' } });
    const option = await screen.findByRole('option', { name: 'Шаргород, Україна' });
    expect(placeQueries).toStrictEqual(['Шаргород']);
    expect(requests).toStrictEqual([{ ...koval, page: 1 }]);
    fireEvent.keyDown(place, { key: 'Escape' });
    expect(place).toHaveValue('Шаргород');
    expect(place).toHaveAttribute('aria-expanded', 'false');
    fireEvent.keyDown(place, { key: 'ArrowDown' });
    expect(place).toHaveAttribute('aria-activedescendant', option.id);
    fireEvent.keyDown(place, { key: 'Enter' });
    expect(place).toHaveValue('Шаргород, Україна');
    expect(screen.queryByText('Шаргород, Україна')).not.toBeInTheDocument();
    const radius = screen.getByLabelText('Радіус');
    expect(radius).toHaveValue('50');
    expect(radius).toBeEnabled();
    expect(radius).toHaveAccessibleDescription('км');
    fireEvent.change(radius, { target: { value: '25' } });
    await waitFor(() => {
      expect(requests.at(-1)).toStrictEqual({ ...koval, geo: { lat: 48.75, lng: 28.08, radiusKm: 25 }, page: 1 });
    });
    expect(screen.getByRole('button', { name: 'Прибрати фільтр «Шаргород · 25 км»' })).toBeVisible();
    expect(new URLSearchParams(location.search).get('near')).toBe('48.750000,28.080000');

    fireEvent.change(radius, { target: { value: '1000' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.blur(radius);
    expect(radius).toBeInvalid();
    expect(screen.getByRole('alert')).toHaveTextContent('Введіть ціле число від 1 до 500.');
    fireEvent.change(radius, { target: { value: '' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Знайти' }));
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(requests).toHaveLength(2);
    expect(new URLSearchParams(location.search).get('radius')).toBe('25');
    fireEvent.change(radius, { target: { value: '100' } });
    await waitFor(() => {
      expect(requests.at(-1)).toStrictEqual({ ...koval, geo: { lat: 48.75, lng: 28.08, radiusKm: 100 }, page: 1 });
    });
    expect(new URLSearchParams(location.search).get('radius')).toBe('100');

    fireEvent.click(screen.getByRole('button', { name: 'Очистити місце' }));
    expect(location.search).toBe('?query=Koval');
    await waitFor(() => { expect(requests.at(-1)).toStrictEqual({ ...koval, page: 1 }); });
    expect(place).toHaveValue('');
    expect(place).toHaveFocus();
    expect(screen.queryByLabelText('Радіус')).not.toBeInTheDocument();

    fireEvent.change(place, { target: { value: 'Немає в довіднику' } });
    expect(await screen.findByText(/Місць не знайдено/u)).toBeInTheDocument();
  });

  it('restores a shared area, resets pagination when a map point changes, and cancels queued radius edits on Back', async () => {
    environment.NEXT_PUBLIC_LOCATIONIQ_KEY = '';
    const requests: unknown[] = [];
    history.replaceState(null, '', path + '?query=Koval&near=50.45%2C30.52&radius=10&page=2');
    server.use(http.post(endpoint, async ({ request }) => {
      const input: unknown = await request.json();
      requests.push(input);
      const { page } = z.object({ page: z.number() }).parse(input);
      return HttpResponse.json({ ...response, page, pages: 3, total: 41 });
    }));
    render(<StructuredSearch knownLocations={[]} />);
    await screen.findByText('Сторінка 2 з 3');
    expect(screen.getByRole('button', { name: 'Прибрати фільтр «50.45000, 30.52000 · 10 км»' })).toBeVisible();
    openFilters();
    const place = screen.getByRole('combobox', { name: 'Центр пошуку' });
    expect(place).toHaveValue('50.45000, 30.52000');
    expect(requests[0]).toStrictEqual({ ...koval, geo: { lat: 50.45, lng: 30.52, radiusKm: 10 }, page: 2 });

    const mapToggle = screen.getByRole('button', { name: 'Обрати на мапі' });
    expect(mapToggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(mapToggle);
    expect(mapToggle).toHaveAccessibleName('Обрати на мапі');
    expect(mapToggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/Перетягніть маркер/u)).toBeVisible();
    fireEvent.click(await screen.findByRole('button', { name: '50.45,30.52 / 10000' }));
    await screen.findByText('Сторінка 1 з 3');
    expect(place).toHaveValue('48.75000, 28.08000');
    fireEvent.click(screen.getByRole('button', { name: 'Наступна' }));
    await screen.findByText('Сторінка 2 з 3');
    const radius = screen.getByLabelText('Радіус');
    fireEvent.change(radius, { target: { value: '' } });
    expect(screen.getByRole('button', { name: '48.750000,28.080000 / 10000' })).toBeInTheDocument();
    fireEvent.change(radius, { target: { value: '40' } });
    history.back();
    await waitFor(() => expect(radius).toHaveValue('10'));
    await screen.findByText('Сторінка 1 з 3');
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 425)); });
    expect(posthog.capture.mock.calls.map(([event]) => event)).toStrictEqual([
      'search_performed', 'search_results_returned', 'search_performed', 'search_results_returned',
      'search_paginated', 'search_results_returned', 'search_performed', 'search_results_returned',
    ]);
    expect(posthog.capture).toHaveBeenCalledWith('search_paginated', expect.objectContaining({
      search_surface: 'mentions_lab', query: 'Koval', translations: koval.translations,
      near: '48.750000,28.080000', radius_km: 10, page: 2,
    }));
    expect(requests.slice(1)).toStrictEqual([1, 2, 1].map((page) => ({
      ...koval, geo: { lat: 48.75, lng: 28.08, radiusKm: 10 }, page,
    })));
    expect(new URLSearchParams(location.search).get('radius')).toBe('10');
  });

  it('labels a shared source point locally and reuses the resolved name when revisiting a map point', async () => {
    const address = 'Велика Русава, Тульчинський район, Вінницька область, 24210, Україна';
    history.replaceState(null, '', path + '?near=50.45%2C30.52&radius=10');
    // Filter edits replace the current URL. Leave a history entry to navigate back to.
    history.pushState(null, '', location.href);
    const reversePoints: Array<[string | null, string | null]> = [];
    server.use(http.get('https://us1.locationiq.com/v1/reverse', ({ request }) => {
      const { searchParams } = new URL(request.url);
      reversePoints.push([searchParams.get('lat'), searchParams.get('lon')]);
      return HttpResponse.json({ display_name: address });
    }));
    render(<StructuredSearch knownLocations={[
      { id: 'kyiv', title: 'Київ 1905 – метрична книга', coordinates: [50.4500001, 30.5200001] },
    ]} />);
    expect(screen.getByRole('button', { name: 'Прибрати фільтр «Київ 1905 – метрична книга · 10 км»' })).toBeVisible();
    openFilters();
    const place = screen.getByRole('combobox', { name: 'Центр пошуку' });
    expect(place).toHaveValue('Київ 1905 – метрична книга');
    fireEvent.click(screen.getByRole('button', { name: 'Обрати на мапі' }));
    fireEvent.click(await screen.findByRole('button', { name: '50.45,30.52 / 10000' }));
    expect(place).toHaveValue('48.75000, 28.08000');
    expect(await screen.findByRole('button', { name: 'Прибрати фільтр «Велика Русава · 10 км»' })).toBeVisible();
    expect(place).toHaveValue(address);
    expect(new URLSearchParams(location.search).get('near')).toBe('48.750000,28.080000');

    history.back();
    await waitFor(() => expect(place).toHaveValue('Київ 1905 – метрична книга'));
    history.forward();
    await waitFor(() => expect(place).toHaveValue(address));
    expect(reversePoints).toStrictEqual([['48.75', '28.08']]);
  });

  it('waits for typing to pause, records the query and field, and provides a link to the source row', async () => {
    const requests: unknown[] = [];
    server.use(http.post(endpoint, async ({ request }) => {
      const input: unknown = await request.json();
      requests.push(input);
      return HttpResponse.json(response);
    }));
    render(<StructuredSearch knownLocations={[]} />);
    expect(screen.getByText(invitation)).toBeVisible();
    const disclosure = screen.getByRole('button', { name: 'Фільтри' });
    expect(disclosure).toHaveAccessibleDescription('Роки, місце, поля пошуку');
    expect(disclosure).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('combobox', { name: 'Поле пошуку' })).not.toBeInTheDocument();
    openFilters();
    const query = screen.getByRole('searchbox');

    fireEvent.change(query, { target: { value: 'Руди' } });
    fireEvent.change(query, { target: { value: 'Рудиця ' } });
    fireEvent.change(screen.getByLabelText('Поле пошуку'), { target: { value: 'note' } });

    expect(location.search).toBe('');
    expect(requests).toStrictEqual([]);
    expect(await screen.findByRole('heading', { name: 'Коблик Іван' })).toBeInTheDocument();
    expect(requests).toStrictEqual([{ q: 'Рудиця', translations: { pl: 'rudycja' }, field: 'note', page: 1 }]);
    expect(disclosure).toHaveAttribute('aria-expanded', 'true');
    expect(location.search).toBe('?query=%D0%A0%D1%83%D0%B4%D0%B8%D1%86%D1%8F&field=note');
    expect(query).toHaveValue('Рудиця ');
    expect(screen.getByText('Заяву зробив Кузьма Рудиця')).toBeInTheDocument();
    expect(screen.getByText('17/34')).toBeVisible();
    const contextLink = screen.getByRole('link', { name: 'Переглянути в таблиці «Кошари», рядок 2' });
    expect(contextLink).toHaveTextContent('Переглянути в таблиці');
    expect(contextLink).toHaveAttribute('href', '/table/1?show_row=table-2');
    expect(screen.getByText('Інші відомості з рядка').closest('details')).not.toHaveAttribute('open');
  });

  it('requires text to search and preserves shared and newly selected filters when the query is cleared', async () => {
    history.replaceState(null, '', path + '?query=+++&year_from=1910');
    const requests: unknown[] = [];
    server.use(http.post(endpoint, async ({ request }) => {
      requests.push(await request.json());
      return HttpResponse.json(response);
    }));
    render(<StructuredSearch knownLocations={[]} />);
    expect(screen.getByText(invitation)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Прибрати фільтр «Від 1910 року»' })).toBeVisible();
    openFilters();
    const query = screen.getByRole('searchbox');
    const tableFilter = screen.getByRole('combobox', { name: 'Таблиця' });
    expect(tableFilter).toBeDisabled();
    expect(screen.getByText('Доступні після пошуку')).toBeVisible();

    fireEvent.change(screen.getByRole('combobox', { name: 'Поле пошуку' }), { target: { value: 'surname' } });
    fireEvent.click(screen.getByRole('button', { name: 'Знайти' }));
    expect(new URLSearchParams(location.search).get('field')).toBe('surname');
    expect(requests).toStrictEqual([]);
    fireEvent.change(query, { target: { value: 'Koval' } });
    await screen.findByRole('heading', { name: 'Коблик Іван' });
    expect(tableFilter).toBeEnabled();
    fireEvent.change(tableFilter, { target: { value: 'table' } });
    await screen.findByRole('button', { name: 'Прибрати фільтр «Таблиця · Кошари»' });
    await waitFor(() => { expect(requests).toHaveLength(2); });

    fireEvent.change(query, { target: { value: 'queued' } });
    fireEvent.change(query, { target: { value: '  ' } });
    expect(screen.getByText(invitation)).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Результати' })).not.toBeInTheDocument();
    expect(tableFilter).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Прибрати фільтр «Таблиця · Кошари»' })).toBeVisible();
    expect(location.search).toBe('?year_from=1910&field=surname&table_id=table');
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 425)); });
    expect(requests).toStrictEqual([
      { ...koval, from: 1910, field: 'surname', page: 1 },
      { ...koval, from: 1910, field: 'surname', table_id: 'table', page: 1 },
    ]);
  });

  it('shows a declarant as written and links both people to the same source row', async () => {
    history.replaceState(null, '', path + '?query=Koval');
    server.use(http.post(endpoint, () => HttpResponse.json({
      ...response,
      hits: [
        ...response.hits,
        {
          id: 'declarant', table_id: 'table', source_row: 2, record_kind: 'name_as_written',
          role: 'заявник', relationship: 'батько',
          attribute_details: JSON.stringify({ 'ПІБ заявителя': 'Василь Іванович Подбернаго / Подберня?' }),
        },
      ],
      total: 2,
    })));
    render(<StructuredSearch knownLocations={[]} />);
    const declarantHeading = await screen.findByRole('heading', { name: 'Василь Іванович Подбернаго / Подберня?' });
    const declarant = declarantHeading.closest('article');
    const deceased = screen.getByRole('heading', { name: 'Коблик Іван' }).closest('article');
    if (!declarant || !deceased) throw new Error('Missing result card');
    expect(within(declarant).getByText('заявник')).toBeVisible();
    expect(within(declarant).getByText('батько')).toBeVisible();
    expect(within(deceased).queryByText('батько')).not.toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: 'Переглянути в таблиці «Кошари», рядок 2' });
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'New' } });
    links[1].addEventListener('click', (event) => { event.preventDefault(); }, { once: true });
    fireEvent.click(links[1]);
    expect(posthog.capture).toHaveBeenCalledWith('search_result_clicked', expect.objectContaining({
      search_surface: 'mentions_lab', search_query: 'Koval', result_position: 1,
      table_id: 'table', row_id: 'table-2', source_row: 2, hit_id: 'declarant',
    }));
    expect(links.map((link) => link.getAttribute('href'))).toStrictEqual(['/table/1?show_row=table-2', '/table/1?show_row=table-2']);
  });

  it('removes filters from collapsed controls and resets a filtered empty search without clearing the query', async () => {
    history.replaceState(null, '', path + '?query=Koval&field=surname&year_from=1900&year_to=1920&locale=uk');
    const requests: unknown[] = [];
    server.use(http.post(endpoint, async ({ request }) => {
      const input = z.looseObject({ field: z.string().optional() }).parse(await request.json());
      requests.push(input);
      return HttpResponse.json(input.field ? blank : response);
    }));
    render(<StructuredSearch knownLocations={[]} />);
    expect(screen.getByRole('button', { name: 'Фільтри' })).toHaveAttribute('aria-expanded', 'false');
    await screen.findByText('Збігів із цими фільтрами немає.');
    fireEvent.click(screen.getByRole('button', { name: 'Прибрати фільтр «Роки 1900–1920»' }));
    expect(screen.queryByRole('button', { name: 'Прибрати фільтр «Роки 1900–1920»' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Фільтри' })).toHaveFocus();
    await screen.findByText('Збігів із цими фільтрами немає.');
    const results = screen.getByRole('region', { name: 'Результати' });
    fireEvent.click(within(results).getByRole('button', { name: 'Скинути фільтри' }));
    expect(await screen.findByRole('heading', { name: 'Коблик Іван' })).toBeVisible();
    expect(screen.getByRole('searchbox')).toHaveValue('Koval');
    expect(screen.queryByRole('list', { name: 'Застосовані фільтри' })).not.toBeInTheDocument();
    expect(location.search).toBe('?query=Koval');
    expect(requests).toStrictEqual([
      { ...koval, field: 'surname', from: 1900, to: 1920, locale: 'uk', page: 1 },
      { ...koval, field: 'surname', locale: 'uk', page: 1 },
      { ...koval, page: 1 },
    ]);
  });

  it('loads a shared search, records pagination and restores the query on Back despite queued typing', async () => {
    const requests: unknown[] = [];
    history.replaceState(null, '', path + '?query=Koval&field=surname&locale=uk&year_from=1910');
    server.use(http.post(endpoint, async ({ request }) => {
      const input: unknown = await request.json();
      requests.push(input);
      const { page } = z.object({ page: z.number() }).parse(input);
      return HttpResponse.json({ ...response, page, pages: 2, total: 21 });
    }));
    render(<StructuredSearch knownLocations={[]} />);
    expect(screen.getByRole('searchbox')).toHaveValue('Koval');
    expect(screen.getByLabelText('Від року')).toHaveValue('1910');
    await screen.findByText('Сторінка 1 з 2');
    fireEvent.click(screen.getByRole('button', { name: 'Наступна' }));
    await screen.findByText('Сторінка 2 з 2');
    expect(new URLSearchParams(location.search).get('page')).toBe('2');
    expect(screen.getByRole('heading', { name: 'Результати' })).toHaveFocus();

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'discard' } });
    history.back();
    await waitFor(() => expect(screen.getByRole('searchbox')).toHaveValue('Koval'));
    await screen.findByText('Сторінка 1 з 2');
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 425)); });
    expect(requests).toStrictEqual([1, 2, 1].map((page) => ({
      q: 'Koval', translations: { ru: 'ковал', uk: 'ковал' }, field: 'surname', locale: 'uk', from: 1910, page,
    })));
    expect(new URLSearchParams(location.search).get('page')).toBeNull();
  });

  it('keeps the newer results when a superseded request resolves late', async () => {
    history.replaceState(null, '', path + '?query=old');
    const started = Promise.withResolvers<undefined>();
    const release = Promise.withResolvers<undefined>();
    server.use(http.post(endpoint, async ({ request }) => {
      const { q } = z.object({ q: z.string().optional() }).parse(await request.json());
      if (q === 'old') {
        started.resolve(undefined);
        await release.promise;
        return HttpResponse.json({ ...response, hits: [{ ...response.hits[0], surname: 'Старий' }] });
      }
      return HttpResponse.json(response);
    }));
    render(<StructuredSearch knownLocations={[]} />);
    await started.promise;
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'new' } });
    fireEvent.click(screen.getByRole('button', { name: 'Знайти' }));
    try {
      expect(await screen.findByRole('heading', { name: 'Коблик Іван' })).toBeInTheDocument();
      expect(location.search).toBe('?query=new');
    } finally {
      await act(async () => {
        release.resolve(undefined);
        await release.promise;
      });
    }
    expect(screen.queryByRole('heading', { name: 'Старий Іван' })).not.toBeInTheDocument();
  });

  it('transliterates a Polish surname in both directions while keeping the original query in the URL', async () => {
    history.replaceState(null, '', path + '?query=Domanski&field=surname');
    const requests: unknown[] = [];
    server.use(http.post(endpoint, async ({ request }) => {
      requests.push(await request.json());
      return HttpResponse.json(response);
    }));
    render(<StructuredSearch knownLocations={[]} />);
    await screen.findByRole('heading', { name: 'Коблик Іван' });
    expect(requests[0]).toStrictEqual({
      q: 'Domanski', field: 'surname', translations: { uk: 'доманський', ru: 'доманский' }, page: 1,
    });
    expect(new URLSearchParams(location.search).get('query')).toBe('Domanski');

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Доманський' } });
    fireEvent.click(screen.getByRole('button', { name: 'Знайти' }));
    await waitFor(() => {
      expect(requests[1]).toStrictEqual({
        q: 'Доманський', field: 'surname', translations: { pl: 'domanski' }, page: 1,
      });
    });
    expect(new URLSearchParams(location.search).get('query')).toBe('Доманський');
  });
});
