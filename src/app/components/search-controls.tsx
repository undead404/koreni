import Link from 'next/link';
import { usePostHog } from 'posthog-js/react';
import {
  type ChangeEvent,
  type FC,
  type KeyboardEvent,
  type SubmitEvent,
  useCallback,
  useState,
} from 'react';

import { normalizeSearchYears } from '../mentions-lab-7k4p/search-years';

import styles from './search-controls.module.css';

export interface ControlsProperties {
  notice?: string;
  filters: { query: string; yearFrom: string; yearTo: string };
  onQueryChange: (query: string) => void;
  onYearCommit: (yearFrom: string, yearTo: string) => void;
}

function newSearchHref(query: string, from: string, to: string) {
  const path = '/mentions-lab-7k4p/';
  if (!query.trim()) return path;

  const parameters = new URLSearchParams({ query: query.trim() });
  const { yearFrom, yearTo } = normalizeSearchYears(from, to);
  if (yearFrom) parameters.set('year_from', yearFrom);
  if (yearTo) parameters.set('year_to', yearTo);
  return `${path}?${parameters}`;
}

const SearchControls: FC<ControlsProperties> = ({
  notice,
  filters,
  onQueryChange,
  onYearCommit,
}) => {
  const posthog = usePostHog();
  const [localYearFrom, setLocalYearFrom] = useState(filters.yearFrom);
  const [localYearTo, setLocalYearTo] = useState(filters.yearTo);
  const [previousYearFrom, setPreviousYearFrom] = useState(filters.yearFrom);
  const [previousYearTo, setPreviousYearTo] = useState(filters.yearTo);

  // Sync local state when parent prop changes
  if (filters.yearFrom !== previousYearFrom) {
    setPreviousYearFrom(filters.yearFrom);
    setLocalYearFrom(filters.yearFrom);
  }
  if (filters.yearTo !== previousYearTo) {
    setPreviousYearTo(filters.yearTo);
    setLocalYearTo(filters.yearTo);
  }

  const handleQueryChange = useCallback(
    (changeEvent: ChangeEvent<HTMLInputElement>) => {
      onQueryChange(changeEvent.target.value);
    },
    [onQueryChange],
  );

  const handleYearFromChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const value = event.target.value;
      setLocalYearFrom(value);

      // Auto-commit if exactly 4 digits or if cleared
      if (value === '' || value.length === 4) {
        onYearCommit(value, localYearTo);
      }
    },
    [localYearTo, onYearCommit],
  );

  const handleYearToChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const value = event.target.value;
      setLocalYearTo(value);

      // Auto-commit if exactly 4 digits or if cleared
      if (value === '' || value.length === 4) {
        onYearCommit(localYearFrom, value);
      }
    },
    [localYearFrom, onYearCommit],
  );

  const handleYearCommit = useCallback(() => {
    onYearCommit(localYearFrom, localYearTo);
  }, [localYearFrom, localYearTo, onYearCommit]);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key !== 'Enter') {
        return;
      }

      event.preventDefault();
      handleYearCommit();
    },
    [handleYearCommit],
  );

  const handleSubmit = useCallback((event: SubmitEvent) => {
    event.preventDefault();
  }, []);

  function trackInvitationClick() {
    try {
      posthog.capture('search_lab_invitation_clicked');
    } catch {
      // Analytics must never interfere with navigation.
    }
  }

  return (
    <>
      <div className={styles.frame}>
        <form
          className={styles.container}
          role="search"
          onSubmit={handleSubmit}
        >
          <div className={styles.inputGroup}>
            <input
              id="genealogical-indexes-search"
              disabled={Boolean(notice)}
              type="search"
              value={filters.query}
              onChange={handleQueryChange}
              className={styles.input}
              placeholder="Мельник"
              aria-label="Шукати в генеалогічних індексах"
            />
          </div>
          <div className={styles.yearFilters}>
            <input
              disabled={Boolean(notice)}
              type="number"
              value={localYearFrom}
              onChange={handleYearFromChange}
              onBlur={handleYearCommit}
              onKeyDown={handleKeyDown}
              placeholder="Рік від"
              aria-label="Рік від"
              name="year_from"
              className={styles.yearInput}
            />
            <span className={styles.separator}>-</span>
            <input
              disabled={Boolean(notice)}
              type="number"
              value={localYearTo}
              onChange={handleYearToChange}
              onBlur={handleYearCommit}
              onKeyDown={handleKeyDown}
              placeholder="Рік до"
              aria-label="Рік до"
              name="year_to"
              className={styles.yearInput}
            />
          </div>
        </form>
        <div role="status" className={styles.notice}>
          {notice}
        </div>
      </div>
      <div className={styles.invitation}>
        <Link
          href={newSearchHref(filters.query, localYearFrom, localYearTo)}
          prefetch={false}
          onClick={trackInvitationClick}
        >
          Спробувати новий пошук
        </Link>
      </div>
    </>
  );
};

export default SearchControls;
