'use client';

import { ChevronDown, X } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { type SubmitEvent, useRef, useState } from 'react';

import guessPageFromRowId from '../helpers/guess-page-from-row-id';
import { readStructuredAttributes, type StructuredHit, type StructuredTable } from '../schemas/structured-search';
import type { SourceLocation } from '../services/map-points';

import GeoFilter from './geo-filter';
import { useSearchPlaceLabels } from './use-search-place-labels';
import { searchFields, type SearchFilter, useStructuredSearch } from './use-structured-search';

import styles from './structured-search.module.css';

const number = new Intl.NumberFormat('uk-UA');
const languages = new Map([['uk', 'Українська'], ['pl', 'Польська'], ['ru', 'Російська']]);
const facets = [['role', 'Роль'], ['locale', 'Мова таблиці']] as const;

interface MentionProperties {
  hit: StructuredHit;
  onOpen: () => void;
  table?: StructuredTable;
}

function Mention({ hit, table, onOpen }: MentionProperties) {
  const attributes = readStructuredAttributes(hit.attribute_details);
  const name = [hit.surname, hit.given_name, hit.middle_name].filter(Boolean).join(' ');
  const context = attributes.find(([label]) => /^(?:п[.іиб]|ф[іи]о|name$|текст$|прізвище.*ім)/iu.test(label))?.[1];
  const title = name || context || 'Джерельний рядок';
  const date = hit.date || table?.years.join('–');
  const tableTitle = table?.title ?? hit.table_id;
  const role = [hit.role, hit.record_kind === 'source_row' && 'Рядок без особи?'].filter(Boolean).join(' · ');
  const rowId = `${hit.table_id}-${hit.source_row}`;
  const sourceUrl = `/${encodeURIComponent(hit.table_id)}/${guessPageFromRowId(rowId)}/?show_row=${encodeURIComponent(rowId)}`;

  return (
    <article className={styles.result}>
      <header className={styles.resultHeader}>
        <h3>{title}</h3>
        {date && <span className={styles.date}>{date}{!hit.date && ' (роки таблиці)'}</span>}
      </header>
      {role && (
        <p className={styles.role}>{role}</p>
      )}
      {(hit.relationship || hit.note) && (
        <dl className={styles.fields}>
          {hit.relationship && <div><dt>Родинний зв’язок</dt><dd>{hit.relationship}</dd></div>}
          {hit.note && <div><dt>Примітка</dt><dd>{hit.note}</dd></div>}
        </dl>
      )}
      <div className={styles.citation}>
        <p>{tableTitle}</p>
        {hit.archive_case && <p>{hit.archive_case}</p>}
        {!hit.archive_case && Boolean(table?.archiveItems.length) && <p>{table?.archiveItems.join(', ')}</p>}
        {hit.page && <p>{/^https?:\/\//iu.test(hit.page)
          ? <a href={hit.page} target="_blank" rel="noopener noreferrer">Скан</a>
          : hit.page}</p>}
        <Link onClick={onOpen} href={sourceUrl} prefetch={false} scroll={false} aria-label={`Переглянути в таблиці «${tableTitle}», рядок ${hit.source_row}`}>
          Переглянути в таблиці
        </Link>
      </div>
      {attributes.length > 0 && (
        <details className={styles.details}>
          <summary>Інші відомості з рядка</summary>
          <dl className={styles.fields}>
            {attributes.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
        </details>
      )}
    </article>
  );
}

interface StructuredSearchProperties {
  knownLocations: SourceLocation[];
}

export default function StructuredSearch({ knownLocations }: StructuredSearchProperties) {
  const parameters = useSearchParams();
  const {
    draft, applied, change, clearFilters, validation, radiusMeters, showRadiusError, validateRadius,
    hasQuery, result, tables, error, pending, search, paginate, trackResultClick, nearbyTables, removedTable,
  } = useStructuredSearch(parameters.toString(), knownLocations);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [tableTitleFilter, setTableTitleFilter] = useState('');
  const { placeLabel, rememberPlace } = useSearchPlaceLabels(draft.near, knownLocations);
  const filterButton = useRef<HTMLButtonElement>(null);
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const hasQueryHint = Boolean(draft.near) && !hasQuery;
  const titleQuery = tableTitleFilter.trim().toLocaleLowerCase('uk-UA');
  const tableOptions = draft.near
    ? new Map(nearbyTables.filter(({ title }) => title.toLocaleLowerCase('uk-UA').includes(titleQuery))
      .map(({ id, title }) => [id, title]))
    : new Map(Object.entries(result?.facets.table_id ?? {}).map(([id, count]) => [
      id, `${tableTitle(id)} (${number.format(count)})`,
    ]));

  const { year_from: yearFrom, year_to: yearTo } = applied;
  let yearsLabel = '';
  if (yearFrom && yearTo) yearsLabel = `Роки ${yearFrom}–${yearTo}`;
  else if (yearFrom) yearsLabel = `Від ${yearFrom} року`;
  else if (yearTo) yearsLabel = `До ${yearTo} року`;

  const filters: Array<[SearchFilter, string]> = [
    ['field', applied.field === 'all' ? '' : `Поле · ${searchFields.find(([value]) => value === applied.field)?.[1] ?? applied.field}`],
    ['years', yearsLabel],
    ...facets.map(([name, label]): [SearchFilter, string] => {
      const value = applied[name];
      return [name, value ? `${label} · ${facetLabel(name, value)}` : ''];
    }),
    ['table_id', applied.table_id ? `Таблиця · ${tableTitle(applied.table_id)}` : ''],
    ['near', applied.near ? `${placeLabel(applied.near, 'short')} · ${applied.radius} км` : ''],
  ];
  const activeFilters = filters.filter(([, label]) => label);
  const hasFilters = activeFilters.length > 0;

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (validation.message) setFiltersOpen(true);
    search();
  }

  function goToPage(page: number) {
    paginate(page);
    resultsHeading.current?.focus();
  }

  function facetLabel(facet: (typeof facets)[number][0], value: string) {
    return facet === 'locale' ? (languages.get(value) ?? value) : value;
  }

  function tableTitle(id: string) {
    return tables?.[id]?.title ?? knownLocations.find((table) => table.id === id)?.title ?? id;
  }

  function removeFilter(filter?: SearchFilter) {
    filterButton.current?.focus();
    clearFilters(filter);
  }

  return (
    <section className={styles.preview} aria-labelledby="structured-title">
      <h1 id="structured-title">Пошук згадок</h1>
      <form role="search" aria-label="Пошук згадок" onSubmit={submit} className={styles.form}>
        <div className={styles.query}>
          <label>
            <span>Пошуковий запит</span>
            <input name="query" type="search" maxLength={200} value={draft.query}
              aria-describedby={hasQueryHint ? 'structured-query-hint' : undefined}
              onChange={(event) => { change('query', event.currentTarget.value); }}
              placeholder="Коблик або Рудиця" />
          </label>
          <button type="submit" className={styles.submit}>Знайти</button>
        </div>
        {hasQueryHint && <p className={styles.facetHint} id="structured-query-hint">
          Щоб знайти згадки в цій зоні, введіть прізвище, ім’я або інший текст.
        </p>}
        <div className={styles.filterBar}>
          <button type="button" ref={filterButton} className={styles.filterToggle} aria-expanded={filtersOpen}
            aria-controls="structured-filters" aria-labelledby="structured-filter-label" aria-describedby="structured-filter-hint"
            onClick={() => { setFiltersOpen(!filtersOpen); }}>
            <span id="structured-filter-label">Фільтри</span>
            <ChevronDown size={16} aria-hidden="true" />
            <span className={styles.filterHint} id="structured-filter-hint">Роки, місце, поля пошуку</span>
          </button>
          {!filtersOpen && validation.message && <p className={styles.message} role="alert">{validation.message}</p>}
        </div>
        {removedTable && (
          <p className={styles.facetHint} role="status">
            Таблиця «{removedTable}» поза зоною пошуку. Фільтр за таблицею скинуто.
          </p>
        )}
        {hasFilters && (
          <div className={styles.appliedFilters}>
            <ul aria-label="Застосовані фільтри" className={styles.filterChips}>
              {activeFilters.map(([key, label]) => (
                <li key={key}>
                  <button type="button" className={styles.chip} aria-label={`Прибрати фільтр «${label}»`}
                    onClick={() => { removeFilter(key); }}>
                    <span>{label}</span>
                    <X size={14} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className={styles.resetFilters} onClick={() => { removeFilter(); }}>Скинути фільтри</button>
          </div>
        )}
        <div className={styles.filterPanel} id="structured-filters" hidden={!filtersOpen}>
          <fieldset className={styles.filterGroup}>
            <legend>Поля пошуку й роки</legend>
            <div className={styles.yearFilters}>
              <label>Поле пошуку
                <select name="field" value={draft.field} onChange={(event) => { change('field', event.currentTarget.value); }}>
                  {searchFields.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label>Від року
                <input name="year_from" type="text" inputMode="numeric" maxLength={4} value={draft.year_from}
                  aria-invalid={validation.isFromInvalid} aria-describedby={validation.isFromInvalid ? 'structured-year-error' : undefined}
                  onChange={(event) => { change('year_from', event.currentTarget.value); }} />
              </label>
              <label>До року
                <input name="year_to" type="text" inputMode="numeric" maxLength={4} value={draft.year_to}
                  aria-invalid={validation.isToInvalid} aria-describedby={validation.isToInvalid ? 'structured-year-error' : undefined}
                  onChange={(event) => { change('year_to', event.currentTarget.value); }} />
              </label>
            </div>
            {validation.message && <p id="structured-year-error" className={styles.message}>{validation.message}</p>}
          </fieldset>
          <fieldset className={styles.filterGroup} aria-describedby={result ? undefined : 'structured-facet-hint'}>
            <legend>Таблиця та роль</legend>
            <div className={styles.tableFilters}>
              {facets.map(([name, label]) => {
                const options = new Map(Object.entries(result?.facets[name] ?? {}));
                const current = draft[name];
                return (
                  <label key={name}>{label}
                    <select name={name} value={current} disabled={!result || (options.size === 0 && !current)}
                      onChange={(event) => { change(name, event.currentTarget.value); }}>
                      <option value="">Усі</option>
                      {current && !options.has(current) && <option value={current}>{facetLabel(name, current)}</option>}
                      {[...options].map(([value, count]) => (
                        <option key={value} value={value}>{facetLabel(name, value)} ({number.format(count)})</option>
                      ))}
                    </select>
                  </label>
                );
              })}
              <div className={styles.tableChoice}>
                {draft.near && (
                  <label>Фільтр за назвою таблиці
                    <input type="text" value={tableTitleFilter}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.preventDefault();
                      }}
                      onChange={(event) => { setTableTitleFilter(event.currentTarget.value); }} />
                  </label>
                )}
                <label>Таблиця
                  <select name="table_id" value={draft.table_id}
                    disabled={(!draft.near && !result) || (tableOptions.size === 0 && !draft.table_id)}
                    onChange={(event) => { change('table_id', event.currentTarget.value); }}>
                    <option value="">Усі</option>
                    {draft.table_id && !tableOptions.has(draft.table_id) && (
                      <option value={draft.table_id}>{tableTitle(draft.table_id)}</option>
                    )}
                    {[...tableOptions].map(([id, title]) => <option key={id} value={id}>{title}</option>)}
                  </select>
                </label>
                {draft.near && radiusMeters !== undefined && tableOptions.size === 0 && (
                  <p className={styles.facetHint} role="status">
                    {nearbyTables.length > 0 ? 'У цій зоні немає таблиць із такою назвою.' : 'У цій зоні немає таблиць.'}
                  </p>
                )}
              </div>
            </div>
            {!result && <p className={styles.facetHint} id="structured-facet-hint">
              {draft.near ? 'Роль і мова таблиці доступні після пошуку.' : 'Доступні після пошуку'}
            </p>}
          </fieldset>
          <GeoFilter
            knownLocations={knownLocations}
            near={draft.near}
            selectedLabel={placeLabel(draft.near)}
            radius={draft.radius}
            radiusMeters={radiusMeters}
            showRadiusError={showRadiusError}
            onRadiusBlur={validateRadius}
            onCenterChange={(value, title) => {
              if (title) rememberPlace(value, title);
              change('near', value);
            }}
            onRadiusChange={(value) => { change('radius', value); }}
            onClear={() => { clearFilters('near'); }}
          />
        </div>
      </form>

      {hasQuery ? (
        <section aria-labelledby="structured-results">
          <div className={styles.resultsHeader}>
            <h2 id="structured-results" ref={resultsHeading} tabIndex={-1}>Результати</h2>
            <p role="status" aria-atomic="true">
              {pending ? 'Пошук…' : result && result.total > 0
                ? `Збігів: ${number.format(result.total)}${result.capped ? '+' : ''}`
                : ''}
            </p>
          </div>
          {error && <p role="alert" className={styles.message}>{error}</p>}
          {!pending && !error && result?.total === 0 && (
            <div className={styles.emptyState}>
              <p className={styles.empty} role="status">
                {hasFilters ? 'Збігів із цими фільтрами немає.' : 'Збігів немає. Спробуйте інший запит.'}
              </p>
              {hasFilters && (
                <button type="button" className={styles.resetFilters} onClick={() => { removeFilter(); }}>Скинути фільтри</button>
              )}
            </div>
          )}
          <div aria-busy={pending}>
            {Boolean(result?.hits.length) && (
              <ul className={styles.resultsList}>
                {result?.hits.map((hit, index) => (
                  <li key={hit.id}><Mention onOpen={() => { trackResultClick(index); }} hit={hit} table={result.tables[hit.table_id]} /></li>
                ))}
              </ul>
            )}
          </div>
          {result && result.pages > 1 && (
            <nav aria-label="Сторінки результатів" className={styles.pager}>
              <button type="button" disabled={pending || result.page <= 1} onClick={() => { goToPage(result.page - 1); }}>Попередня</button>
              <span>Сторінка {result.page} з {result.pages}</span>
              <button type="button" disabled={pending || result.page >= result.pages} onClick={() => { goToPage(result.page + 1); }}>Наступна</button>
            </nav>
          )}
        </section>
      ) : <p className={styles.invitation}>Можливо, десь тут є і твої корені?</p>}
    </section>
  );
}
