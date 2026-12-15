import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import StructuredSearch from './structured-search';

vi.mock('../environment', () => ({ default: { NEXT_PUBLIC_API_SITE: 'https://koreni.test' } }));

const server = setupServer();

beforeAll(() => { server.listen({ onUnhandledFrame: 'error' }); });
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => { server.close(); });

describe('unlisted structured search', () => {
  it('submits a field-specific query and renders the citation and note', async () => {
    server.use(http.post('https://koreni.test/api/mentions-lab-7k4p/search', async ({ request }) => {
      expect(await request.json()).toStrictEqual({ q: 'Рудиця', field: 'note', page: 1 });
      return HttpResponse.json({
        hits: [{
          id: 'record', table_id: 'table', source_row: 2, record_kind: 'mention',
          given_name: 'Іван', surname: 'Коблик', note: 'Заяву зробив Кузьма Рудиця',
          attribute_details: '{}',
        }],
        tables: { table: { title: 'Кошари', years: [1921], archiveItems: [], author: 'Індексатор' } },
        facets: { table_id: { table: 1 } }, page: 1, pages: 1, total: 1, capped: false, elapsed: 1,
      });
    }));
    render(<StructuredSearch />);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Рудиця' } });
    fireEvent.change(screen.getByLabelText('Поле пошуку'), { target: { value: 'note' } });
    fireEvent.click(screen.getByRole('button', { name: 'Знайти' }));
    expect(await screen.findByRole('heading', { name: 'Коблик Іван' })).toBeInTheDocument();
    expect(screen.getByText('Заяву зробив Кузьма Рудиця')).toBeInTheDocument();
    expect(screen.getByText('Кошари · рядок 2')).toBeInTheDocument();
  });
});
