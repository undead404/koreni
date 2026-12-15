import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import StructuredSearch from './structured-search';

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(location.search) }));
vi.mock('../environment', () => ({ default: { NEXT_PUBLIC_API_SITE: 'https://koreni.test' } }));

const endpoint = 'https://koreni.test/api/mentions-lab-7k4p/search';
const path = '/mentions-lab-7k4p/';
const server = setupServer();
const response = {
  hits: [{
    id: 'record', table_id: 'table', source_row: 2, record_kind: 'mention',
    given_name: 'Іван', surname: 'Коблик', note: 'Заяву зробив Кузьма Рудиця',
    attribute_details: '{"Стан":"Козак"}',
  }],
  tables: { table: { title: 'Кошари', years: [1921], archiveItems: ['Фонд 5'], author: 'Індексатор' } },
  facets: { table_id: { table: 1 } }, page: 1, pages: 1, total: 1, capped: false, elapsed: 1,
};
const blank = { ...response, hits: [], total: 0 };

beforeAll(() => { server.listen({ onUnhandledFrame: 'error' }); });
beforeEach(() => { history.replaceState(null, '', path); });
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => { server.close(); });

describe('unlisted structured search', () => {
  it('waits for typing to pause, records the query and field, and provides a link to the source row', async () => {
    const requests: unknown[] = [];
    server.use(http.post(endpoint, async ({ request }) => {
      const input: unknown = await request.json();
      requests.push(input);
      return HttpResponse.json(requests.length === 1 ? blank : response);
    }));
    render(<StructuredSearch />);
    await screen.findByText('Збігів немає. Спробуйте інший запит або змініть фільтри.');
    const query = screen.getByRole('searchbox');

    fireEvent.change(query, { target: { value: 'Руди' } });
    fireEvent.change(query, { target: { value: 'Рудиця ' } });
    fireEvent.change(screen.getByLabelText('Поле пошуку'), { target: { value: 'note' } });

    expect(location.search).toBe('');
    expect(requests).toStrictEqual([{ page: 1 }]);
    expect(await screen.findByRole('heading', { name: 'Коблик Іван' })).toBeInTheDocument();
    expect(requests).toStrictEqual([{ page: 1 }, { q: 'Рудиця', translations: { pl: 'rudycja' }, field: 'note', page: 1 }]);
    expect(location.search).toBe('?query=%D0%A0%D1%83%D0%B4%D0%B8%D1%86%D1%8F&field=note');
    expect(query).toHaveValue('Рудиця ');
    expect(screen.getByText('Заяву зробив Кузьма Рудиця')).toBeInTheDocument();
    const contextLink = screen.getByRole('link', { name: 'Переглянути в контексті, рядок 2 у таблиці «Кошари»' });
    expect(contextLink).toHaveTextContent('Переглянути в контексті');
    expect(contextLink).toHaveAttribute('href', '/table/1?show_row=table-2');
    expect(screen.getByText('Інші відомості з рядка').closest('details')).not.toHaveAttribute('open');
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
    render(<StructuredSearch />);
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
    render(<StructuredSearch />);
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
    render(<StructuredSearch />);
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
