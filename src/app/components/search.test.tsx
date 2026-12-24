import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  Mock,
  vi,
} from 'vitest';

import search from '../services/search';

import { SearchPage } from './search';

vi.mock('next/navigation', () => ({
  usePathname: vi.fn(() => '/'),
  useRouter: vi.fn(),
  useSearchParams: vi.fn(),
}));

vi.mock('../environment', () => ({
  default: { NEXT_PUBLIC_TYPESENSE_HOST: 'https://typesense.host/proxy/' },
}));
const healthUrl = 'https://typesense.host/proxy/health';
const server = setupServer(
  http.get(healthUrl, () => HttpResponse.json({ ok: true })),
);
beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
});
afterAll(() => {
  server.close();
});
vi.mock('../hocs/with-error-boundary');
vi.mock('../services/search', () => ({
  __esModule: true,
  default: vi.fn(),
}));
vi.mock('../services/typesense', () => ({
  __esModule: true,
  default: vi.fn(),
}));

const mockSearchResults = [
  {
    document: { id: '1', tableId: 'table1', title: 'Document 1', year: 1820 },
    highlight: {
      data: {
        field1: {
          snippet: '<strong>highlighted</strong> text',
          matched_tokens: ['highlighted'],
        },
      },
    },
    text_match_info: { typo_prefix_score: 0 },
  },
  {
    document: { id: '2', tableId: 'table2', title: 'Document 2', year: 1825 },
    highlight: {
      data: {
        field2: {
          snippet: '<strong>another</strong> highlight',
          matched_tokens: ['another'],
        },
      },
    },
    text_match_info: { typo_prefix_score: 0 },
  },
];

const mockSearchParameters = new URLSearchParams({ query: 'test' });

describe('SearchPage component', () => {
  const mockRouter = { push: vi.fn(), replace: vi.fn() };

  // Cleanup after each test
  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    server.resetHandlers();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  beforeEach(() => {
    (useRouter as Mock).mockReturnValue(mockRouter);
    (usePathname as Mock).mockReturnValue('/');
    (useSearchParams as Mock).mockReturnValue(mockSearchParameters);
    (search as Mock).mockResolvedValue([
      mockSearchResults,
      mockSearchResults.length,
    ]);
  });

  it('blocks a shared query until healthy and restores it when the tab returns', async () => {
    server.use(http.get(healthUrl, () => HttpResponse.json({ ok: false })));
    render(<SearchPage recordsNumber={10} />);
    expect(
      screen.getByText('Перевіряємо доступність пошуку…'),
    ).toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toBeDisabled();
    await screen.findByText('Пошук тимчасово недоступний.');
    expect(
      screen.getByRole('link', { name: 'Спробувати новий пошук' }),
    ).toHaveAttribute('href', '/mentions-lab-7k4p?query=test');
    expect(search).not.toHaveBeenCalled();
    server.resetHandlers();
    fireEvent(document, new Event('visibilitychange'));
    await waitFor(() => {
      expect(search).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByRole('searchbox')).toBeEnabled();
  });

  it('recovers after a failed search and a 503 health check', async () => {
    vi.mocked(search).mockRejectedValueOnce(new Error('offline'));

    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    let checks = 0;
    server.use(
      http.get(healthUrl, () =>
        HttpResponse.json({ ok: true }, { status: ++checks === 2 ? 503 : 200 }),
      ),
    );
    render(<SearchPage recordsNumber={10} />);
    await screen.findByText('Пошук тимчасово недоступний.');
    expect(screen.getByRole('searchbox')).toHaveValue('test');
    expect(search).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(30_000);
    vi.useRealTimers();
    await waitFor(() => {
      expect(search).toHaveBeenCalledTimes(2);
    });
  });

  it('should render the search controls and results components', () => {
    const { getByPlaceholderText } = render(<SearchPage recordsNumber={10} />);

    expect(getByPlaceholderText('Мельник')).toBeInTheDocument();
  });

  it('links to the latest search before the homepage URL updates and resets pagination', async () => {
    vi.stubEnv('__NEXT_TRAILING_SLASH', 'true');
    (useSearchParams as Mock).mockReturnValue(
      new URLSearchParams('query=test&page=2&year_from=1800'),
    );
    render(<SearchPage recordsNumber={1000} />);
    await waitFor(() => {
      expect(search).toHaveBeenCalled();
    });
    const link = screen.getByRole('link', { name: 'Спробувати новий пошук' });
    fireEvent.change(screen.getByRole('searchbox'), {
      target: { value: ' Мельник & Коваль ' },
    });
    fireEvent.change(screen.getByLabelText('Рік до'), {
      target: { value: '1900' },
    });
    const parameters = new URLSearchParams({
      query: 'Мельник & Коваль',
      year_from: '1800',
      year_to: '1900',
    });
    expect(link).toHaveAttribute('href', `/mentions-lab-7k4p/?${parameters}`);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } });
    expect(link).toHaveAttribute('href', '/mentions-lab-7k4p/');
  });

  it('triggers router.replace to retreat when on an empty page beyond total results', async () => {
    const searchParametersForRetreat = new URLSearchParams({
      page: '13',
      query: 'Мельник',
    });
    (useSearchParams as Mock).mockReturnValue(searchParametersForRetreat);
    (search as Mock).mockResolvedValueOnce([[], 480]);

    render(<SearchPage recordsNumber={1000} />);

    await waitFor(() => {
      expect(mockRouter.replace).toHaveBeenCalledWith(
        expect.stringContaining('page=12'),
        expect.objectContaining({ scroll: false }),
      );
    });
  });

  it('maintains bounded page count and disabled Next button after retreating to a page with hits', async () => {
    const searchParametersPage13 = new URLSearchParams({
      page: '13',
      query: 'Мельник',
    });
    (useSearchParams as Mock).mockReturnValue(searchParametersPage13);
    (search as Mock).mockResolvedValueOnce([[], 480]);

    const { rerender } = render(<SearchPage recordsNumber={1000} />);

    await waitFor(() => {
      expect(mockRouter.replace).toHaveBeenCalledWith(
        expect.stringContaining('page=12'),
        expect.objectContaining({ scroll: false }),
      );
    });

    const searchParametersPage12 = new URLSearchParams({
      page: '12',
      query: 'Мельник',
    });
    (useSearchParams as Mock).mockReturnValue(searchParametersPage12);
    (search as Mock).mockResolvedValueOnce([mockSearchResults, 480]);

    rerender(<SearchPage recordsNumber={1000} />);

    await waitFor(() => {
      expect(screen.getByText('Сторінка 12 з 12')).toBeInTheDocument();
    });

    const nextButton = screen.getByRole('button', { name: 'Наступна' });
    expect(nextButton).toBeDisabled();
  });
});
