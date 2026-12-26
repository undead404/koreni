'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import useSearch from '../hooks/use-search';
import useSearchHealth from '../hooks/use-search-health';

import SearchControls from './search-controls';
import SearchPagination from './search-pagination';
import SearchResults from './search-results';

import styles from './search.module.css';
const PER_PAGE = 24;
export function SearchPage({ recordsNumber }: { recordsNumber: number }) {
  const searchParameters = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const { status, reportFailure } = useSearchHealth();
  const { error, handleSearch, ...rest } = useSearch(reportFailure);
  const isAvailable = status === 'ready' || status === 'rechecking';
  const notice =
    status === 'checking'
      ? 'Перевіряємо доступність пошуку…'
      : status === 'unavailable'
        ? 'Пошук тимчасово недоступний.'
        : undefined;

  const [filters, setFilters] = useState({
    query: searchParameters.get('query') || '',
    yearFrom: searchParameters.get('year_from') || '',
    yearTo: searchParameters.get('year_to') || '',
  });

  // Extract current page from URL, defaulting to 1
  const currentPage = Math.trunc(Number(searchParameters.get('page') || '1'));
  const totalPages = Math.ceil(rest.resultsNumber / PER_PAGE);

  const activeQuery = searchParameters.get('query') || '';
  const activeYearFrom = searchParameters.get('year_from') || '';
  const activeYearTo = searchParameters.get('year_to') || '';

  // The URL is the single source of truth for fetching data.
  useEffect(() => {
    if (!isAvailable) return;
    void handleSearch(activeQuery, activeYearFrom, activeYearTo, currentPage);
  }, [
    isAvailable,
    activeQuery,
    activeYearFrom,
    activeYearTo,
    currentPage,
    handleSearch,
  ]);

  // Auto-retreat from empty pages caused by Typesense found-count over-approximation.
  // When a page > 1 returns empty hits but the corrected ceiling is lower,
  // silently redirect to the last valid page (page - 1).
  useEffect(() => {
    if (
      !isAvailable ||
      error ||
      rest.resultsNumber <= 0 ||
      currentPage <= totalPages ||
      rest.isLoading
    ) {
      return;
    }

    const newParameters = new URLSearchParams(searchParameters.toString());
    newParameters.set('page', totalPages.toString());
    router.replace(`${pathname}?${newParameters.toString()}`, {
      scroll: false,
    });
  }, [
    isAvailable,
    error,
    rest.resultsNumber,
    currentPage,
    totalPages,
    rest.isLoading,
    pathname,
    router,
    searchParameters,
  ]);

  // Debounce the URL update. This prevents spamming Next.js router history.
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      const trimmedQuery = filters.query.trim();
      const trimmedYearFrom = filters.yearFrom.trim();
      const trimmedYearTo = filters.yearTo.trim();

      // Only push to router if the intended state differs from the URL
      if (
        trimmedQuery !== activeQuery ||
        trimmedYearFrom !== activeYearFrom ||
        trimmedYearTo !== activeYearTo
      ) {
        const parameters = new URLSearchParams(searchParameters.toString());

        if (trimmedQuery) {
          parameters.set('query', trimmedQuery);
        } else {
          parameters.delete('query');
        }

        if (trimmedYearFrom) {
          parameters.set('year_from', trimmedYearFrom);
        } else {
          parameters.delete('year_from');
        }

        if (trimmedYearTo) {
          parameters.set('year_to', trimmedYearTo);
        } else {
          parameters.delete('year_to');
        }

        parameters.set('page', '1'); // Reset to page 1 on new search query or filters

        if (!trimmedQuery && !trimmedYearFrom && !trimmedYearTo) {
          parameters.delete('page');
        }

        // scroll: false prevents the page from jumping to the top on every keystroke
        router.replace(`${pathname}?${parameters.toString()}`, {
          scroll: false,
        });
      }
    }, 400); // 400ms is the standard optimal threshold for text input debouncing

    return () => {
      clearTimeout(timeoutId);
    };
  }, [
    filters,
    activeQuery,
    activeYearFrom,
    activeYearTo,
    pathname,
    router,
    searchParameters,
  ]);

  const handleQueryChange = useCallback((query: string) => {
    setFilters((previous) => ({ ...previous, query }));
  }, []);

  const handleYearCommit = useCallback((yearFrom: string, yearTo: string) => {
    setFilters((previous) => ({ ...previous, yearFrom, yearTo }));
  }, []);

  const handlePageChange = useCallback(
    (newPage: number) => {
      const newParameters = new URLSearchParams(searchParameters.toString());
      newParameters.set('page', newPage.toString());
      // scroll: true forces viewport back to the top of results when paginating
      router.push(`${pathname}?${newParameters.toString()}`, { scroll: true });
    },
    [pathname, router, searchParameters],
  );

  return (
    <section className={styles.section} aria-label="Пошук по записах">
      <SearchControls
        notice={notice}
        filters={filters}
        onQueryChange={handleQueryChange}
        onYearCommit={handleYearCommit}
      />

      {isAvailable && error && (
        <div className={styles.errorMessage} role="alert" aria-live="assertive">
          {error}
        </div>
      )}

      {isAvailable && !error && (
        <SearchResults
          recordsNumber={recordsNumber}
          searchValue={searchParameters.get('query') || ''}
          {...rest}
        />
      )}
      {/* Pagination Controls */}
      {isAvailable &&
        !error &&
        rest.resultsNumber > PER_PAGE &&
        !rest.isLoading && (
          <SearchPagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={handlePageChange}
          />
        )}
    </section>
  );
}

export default SearchPage;
