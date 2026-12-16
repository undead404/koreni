'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { type SubmitEvent, useRef } from 'react';

import type { Location } from '../components/contribute/types';
import guessPageFromRowId from '../helpers/guess-page-from-row-id';
import { readStructuredAttributes, type StructuredHit, type StructuredTable } from '../schemas/structured-search';

import GeoFilter from './geo-filter';
import { searchFields, useStructuredSearch } from './use-structured-search';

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
    draft, change, clearPlace, validation, radiusMeters, showRadiusError, validateRadius,
    result, error, pending, search, paginate,
  } = useStructuredSearch(parameters.toString());
  const resultsHeading = useRef<HTMLHeadingElement>(null);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    search();
  }

  function goToPage(page: number) {
    paginate(page);
    resultsHeading.current?.focus();
  }

  function facetLabel(facet: (typeof facets)[number][0], value: string) {
    if (facet === 'locale') return languages.get(value) ?? value;
    if (facet === 'table_id') return result?.tables[value]?.title ?? value;
    return value;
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
              placeholder="Наприклад, Коблик або Рудиця" />
          </label>
          <button type="submit" className={styles.submit}>Знайти</button>
        </div>
        <fieldset className={styles.filterGroup}>
          <legend>Фільтри пошуку</legend>
          <div className={styles.filters}>
            <label>Поле пошуку
              <select name="field" value={draft.field} onChange={(event) => { change('field', event.currentTarget.value); }}>
                {searchFields.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            {facets.map(([name, label]) => {
              const options = new Map(Object.entries(result?.facets[name] ?? {}));
              const current = draft[name];
              if (current && !options.has(current)) options.set(current, 0);
              return (
                <label key={name}>{label}
                  <select name={name} value={current} onChange={(event) => { change(name, event.currentTarget.value); }}>
                    <option value="">Усі</option>
                    {[...options].map(([value, count]) => (
                      <option key={value} value={value}>{facetLabel(name, value)} ({number.format(count)})</option>
                    ))}
                  </select>
                </label>
              );
            })}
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
          radius={draft.radius}
          radiusMeters={radiusMeters}
          showRadiusError={showRadiusError}
          onRadiusBlur={validateRadius}
          onCenterChange={(value) => { change('near', value); }}
          onRadiusChange={(value) => { change('radius', value); }}
          onClear={clearPlace}
        />
      </form>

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
          <p className={styles.empty} role="status">Збігів немає. Спробуйте інший запит або змініть фільтри.</p>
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
    </section>
  );
}
