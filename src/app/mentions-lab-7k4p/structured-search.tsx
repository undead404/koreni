'use client';

import { ChevronDown, X } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { type SubmitEvent, useRef, useState } from 'react';

import type { Location } from '../components/contribute/types';
import guessPageFromRowId from '../helpers/guess-page-from-row-id';
import { readStructuredAttributes, type StructuredHit, structuredSearchCenterSchema, type StructuredTable } from '../schemas/structured-search';

import GeoFilter from './geo-filter';
import { searchFields, type SearchFilter, useStructuredSearch } from './use-structured-search';

import styles from './structured-search.module.css';

const number = new Intl.NumberFormat('uk-UA');
const languages = new Map([['uk', 'Українська'], ['pl', 'Польська'], ['ru', 'Російська']]);
const facets = [['role', 'Роль'], ['locale', 'Мова таблиці'], ['table_id', 'Таблиця']] as const;

interface MentionProperties {
  hit: StructuredHit;
  table?: StructuredTable;
}

function Mention({ hit, table }: MentionProperties) {
  const attributes = readStructuredAttributes(hit.attribute_details);
  const name = [hit.surname, hit.given_name, hit.middle_name].filter(Boolean).join(' ');
  const context = attributes.find(([label]) => /^(?:п[.іиб]|ф[іи]о|name$|текст$|прізвище.*ім)/iu.test(label))?.[1];
  const title = name || context || 'Джерельний рядок';
  const date = hit.date || table?.years.join('–');
  const tableTitle = table?.title ?? hit.table_id;
  const rowId = `${hit.table_id}-${hit.source_row}`;
  const sourceUrl = `/${encodeURIComponent(hit.table_id)}/${guessPageFromRowId(rowId)}/?show_row=${encodeURIComponent(rowId)}`;

  return (
    <article className={styles.result}>
      <header className={styles.resultHeader}>
        <h3>{title}</h3>
        {date && <span className={styles.date}>{date}{!hit.date && ' (роки таблиці)'}</span>}
      </header>
      {(hit.role || hit.record_kind === 'source_row') && (
        <p className={styles.role}>{hit.role || 'Рядок без виділеної особи'}</p>
      )}
      {(hit.relationship || hit.note) && (
        <dl className={styles.fields}>
          {hit.relationship && <div><dt>Родинний зв’язок</dt><dd>{hit.relationship}</dd></div>}
          {hit.note && <div><dt>Примітка</dt><dd>{hit.note}</dd></div>}
        </dl>
      )}
      <div className={styles.citation}>
        <p>{tableTitle}</p>
        {Boolean(table?.archiveItems.length) && <p>{table?.archiveItems.join(', ')}</p>}
        <Link href={sourceUrl} prefetch={false} aria-label={`Переглянути в контексті, рядок ${hit.source_row} у таблиці «${tableTitle}»`}>
          Переглянути в контексті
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
  knownLocations: Location[];
}

export default function StructuredSearch({ knownLocations }: StructuredSearchProperties) {
  const parameters = useSearchParams();
  const {
    draft, applied, change, clearFilters, validation, radiusMeters, showRadiusError, validateRadius,
    hasQuery, result, tables, error, pending, search, paginate,
  } = useStructuredSearch(parameters.toString());
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState<{ point: string; title: string }>();
  const filterButton = useRef<HTMLButtonElement>(null);
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const hasFacets = Boolean(result);

  const { year_from: yearFrom, year_to: yearTo } = applied;
  let yearsLabel = '';
  if (yearFrom && yearTo) yearsLabel = `Роки ${yearFrom}–${yearTo}`;
  else if (yearFrom) yearsLabel = `Від ${yearFrom} року`;
  else if (yearTo) yearsLabel = `До ${yearTo} року`;

  const filters: Array<[SearchFilter, string]> = [
    ['field', applied.field === 'all' ? '' : `Поле · ${searchFields.find(([value]) => value === applied.field)?.[1] ?? applied.field}`],
    ['years', yearsLabel],
    ['near', applied.near ? `${placeLabel(applied.near)} · ${applied.radius} км` : ''],
    ...facets.map(([name, label]): [SearchFilter, string] => {
      const value = applied[name];
      return [name, value ? `${label} · ${facetLabel(name, value)}` : ''];
    }),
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
    if (facet === 'locale') return languages.get(value) ?? value;
    if (facet === 'table_id') return tables?.[value]?.title ?? value;
    return value;
  }

  function placeLabel(point: string) {
    if (selectedPlace?.point === point) return selectedPlace.title;
    return structuredSearchCenterSchema.safeParse(point).data?.map((value) => value.toFixed(5)).join(', ');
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
              onChange={(event) => { change('query', event.currentTarget.value); }}
              placeholder="Коблик або Рудиця" />
          </label>
          <button type="submit" className={styles.submit}>Знайти</button>
        </div>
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
            <div className={styles.filters}>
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
          <GeoFilter
            knownLocations={knownLocations}
            near={draft.near}
            selectedLabel={placeLabel(draft.near)}
            radius={draft.radius}
            radiusMeters={radiusMeters}
            showRadiusError={showRadiusError}
            onRadiusBlur={validateRadius}
            onCenterChange={(value, title) => {
              setSelectedPlace(title ? { point: value, title } : undefined);
              change('near', value);
            }}
            onRadiusChange={(value) => { change('radius', value); }}
            onClear={() => { clearFilters('near'); }}
          />
          <fieldset className={styles.filterGroup} disabled={!hasFacets}
            aria-describedby={hasFacets ? undefined : 'structured-facet-hint'}>
            <legend>Таблиця та роль</legend>
            <div className={styles.filters}>
              {facets.map(([name, label]) => {
                const options = new Map(Object.entries(result?.facets[name] ?? {}));
                const current = draft[name];
                return (
                  <label key={name}>{label}
                    <select name={name} value={current} disabled={options.size === 0 && !current}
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
            </div>
            {!hasFacets && <p className={styles.facetHint} id="structured-facet-hint">Доступні після пошуку</p>}
          </fieldset>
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
                {result?.hits.map((hit) => (
                  <li key={hit.id}><Mention hit={hit} table={result.tables[hit.table_id]} /></li>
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
