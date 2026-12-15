'use client';

import { type SubmitEvent, useEffect, useRef, useState } from 'react';

import environment from '../environment';
import {
  readStructuredAttributes,
  type StructuredHit,
  structuredSearchErrorSchema,
  type StructuredSearchResponse,
  structuredSearchResponseSchema,
  type StructuredTable,
} from '../schemas/structured-search';

import styles from './structured-search.module.css';

const number = new Intl.NumberFormat('uk-UA');
const languages = new Map([['uk', 'Українська'], ['pl', 'Польська'], ['ru', 'Російська']]);
const facets = [['role', 'Роль'], ['locale', 'Мова таблиці'], ['table_id', 'Таблиця']] as const;
type SearchInput = Record<string, string | number>;

interface MentionProperties {
  hit: StructuredHit;
  table?: StructuredTable;
}

function Mention({ hit, table }: MentionProperties) {
  const attributes = readStructuredAttributes(hit.attribute_details);
  const name = [hit.surname, hit.given_name, hit.middle_name].filter(Boolean).join(' ');
  const context = attributes.find(([label]) => /^(?:п[.іиб]|ф[іи]о|name$|текст$|прізвище.*ім)/iu.test(label))?.[1];
  const date = hit.date ?? (table?.years.length ? table.years.join('–') + ' · роки таблиці' : '');
  const labels = [date, hit.role, hit.record_kind === 'source_row' && 'Рядок без виділеної особи'].filter(Boolean);
  return (
    <article className={styles.result}>
      {labels.length > 0 && <small>{labels.join(' · ')}</small>}
      <h3>{name || context || 'Джерельний рядок'}</h3>
      <p>{[table?.title ?? hit.table_id, `рядок ${hit.source_row}`, ...(table?.archiveItems ?? [])].join(' · ')}</p>
      {hit.relationship && <p>{hit.relationship}</p>}
      {hit.note && <p>{hit.note}</p>}
      {attributes.length > 0 && (
        <details>
          <summary>Відомості з таблиці</summary>
          <dl>{attributes.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        </details>
      )}
    </article>
  );
}

export default function StructuredSearch() {
  const [result, setResult] = useState<StructuredSearchResponse>();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const latest = useRef<AbortController | undefined>(undefined);
  const committed = useRef<SearchInput>({});

  useEffect(() => () => latest.current?.abort(), []);

  async function search(query: SearchInput, page: number) {
    latest.current?.abort();
    const request = new AbortController();
    latest.current = request;
    setPending(true);
    setError('');
    try {
      const url = new URL('/api/mentions-lab-7k4p/search', environment.NEXT_PUBLIC_API_SITE || location.origin);
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...query, page }),
        signal: request.signal,
      });
      const data: unknown = await response.json();
      if (request.signal.aborted) return;
      if (!response.ok) {
        const failure = structuredSearchErrorSchema.safeParse(data);
        setError(failure.success ? failure.data.error : 'Пошук тимчасово недоступний.');
        return;
      }
      setResult(structuredSearchResponseSchema.parse(data));
    } catch {
      if (!request.signal.aborted) setError('Пошук тимчасово недоступний.');
    } finally {
      if (!request.signal.aborted) setPending(false);
    }
  }

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const input: SearchInput = {};
    for (const [name, value] of values) {
      if (typeof value === 'string' && value !== '') input[name] = name === 'from' || name === 'to' ? Number(value) : value;
    }
    committed.current = input;
    void search(input, 1);
  }

  function facetLabel(facet: (typeof facets)[number][0], value: string) {
    if (facet === 'locale') return languages.get(value) ?? value;
    if (facet === 'table_id') return result?.tables[value]?.title ?? value;
    return value;
  }

  return (
    <section className={styles.preview} aria-labelledby="structured-title">
      <h1 id="structured-title">Пошук згадок</h1>
      <form onSubmit={onSubmit} className={styles.form}>
        <div className={styles.query}>
          <label>Пошуковий запит <input name="q" type="search" maxLength={200} placeholder="Наприклад, Коблик або Рудиця" /></label>
          <button type="submit">Знайти</button>
        </div>
        <div className={styles.filters}>
          <label>Поле пошуку
            <select name="field">
              <option value="all">Усі поля</option>
              <option value="surname">Прізвище</option>
              <option value="given_name">Ім’я</option>
              <option value="middle_name">По батькові</option>
              <option value="role">Роль</option>
              <option value="relationship">Родинний зв’язок</option>
              <option value="note">Примітка</option>
              <option value="attributes">Інші відомості</option>
              <option value="table">Назва або код таблиці</option>
              <option value="date">Дата згадки</option>
            </select>
          </label>
          {facets.map(([name, label]) => {
            const options = new Map(Object.entries(result?.facets[name] ?? {}));
            const current = selected[name];
            if (current && !options.has(current)) options.set(current, 0);
            return (
              <label key={name}>{label}
                <select name={name} value={current || ''} onChange={(event) => {
                  const { value } = event.currentTarget;
                  setSelected((prior) => ({ ...prior, [name]: value }));
                }}>
                  <option value="">Усі</option>
                  {[...options].map(([value, count]) => (
                    <option key={value} value={value}>{facetLabel(name, value)} ({number.format(count)})</option>
                  ))}
                </select>
              </label>
            );
          })}
          <label>Від року <input name="from" type="number" min={1000} max={2099} /></label>
          <label>До року <input name="to" type="number" min={1000} max={2099} /></label>
        </div>
      </form>
      <section aria-labelledby="structured-results" aria-busy={pending}>
        <h2 id="structured-results">Результати</h2>
        <p role="status">{pending ? 'Пошук…' : error || (result ? number.format(result.total) + (result.capped ? '+' : '') + ' збігів' : '')}</p>
        {result?.hits.map((hit) => <Mention key={hit.id} hit={hit} table={result.tables[hit.table_id]} />)}
        {result && result.pages > 1 && (
          <nav aria-label="Сторінки результатів" className={styles.pager}>
            <button type="button" disabled={pending || result.page <= 1} onClick={() => void search(committed.current, result.page - 1)}>Попередня</button>
            <span>{result.page} / {result.pages}</span>
            <button type="button" disabled={pending || result.page >= result.pages} onClick={() => void search(committed.current, result.page + 1)}>Наступна</button>
          </nav>
        )}
      </section>
    </section>
  );
}
