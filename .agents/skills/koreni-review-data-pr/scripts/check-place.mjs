import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

import { parse } from 'yaml';

const [file, name] = process.argv.slice(2);
if (!file || !name?.trim()) {
  throw new Error('Usage: check-place.mjs <record.yaml> "<settlement name>"');
}

const { location } = parse(readFileSync(file, 'utf8'));
if (
  !Array.isArray(location) ||
  location.length !== 2 ||
  location.some((element) => !Number.isFinite(element)) ||
  Math.abs(location[0]) > 90 ||
  Math.abs(location[1]) > 180
) {
  throw new Error(
    'Expected location: [latitude, longitude] in decimal degrees',
  );
}

const key = process.env.NEXT_PUBLIC_LOCATIONIQ_KEY?.trim();
if (!key) throw new Error('Set NEXT_PUBLIC_LOCATIONIQ_KEY to use LocationIQ');

async function lookup(endpoint, parameters) {
  const url = new URL('https://us1.locationiq.com/v1/' + endpoint);
  url.search = new URLSearchParams({
    key,
    format: 'json',
    'accept-language': 'uk',
    ...parameters,
  });
  let response;
  try {
    response = await fetch(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new Error('LocationIQ ' + endpoint + ' request failed');
  }
  if (response.status === 404) return [];
  if (!response.ok)
    throw new Error(
      'LocationIQ ' + endpoint + ' returned HTTP ' + response.status,
    );
  const data = await response.json();
  return (Array.isArray(data) ? data : [data]).map((place) => ({
    label: place.display_name,
    type: place.type,
    coordinates: [Number(place.lat), Number(place.lon)],
    address: place.address,
  }));
}

const [lat, lon] = location;
const nearby = await lookup('reverse', { lat, lon, zoom: 14 });
console.log(JSON.stringify({ location, nearby }, null, 2));
await delay(1100);
const candidates = await lookup('search', {
  q: name.trim(),
  countrycodes: 'ua',
  addressdetails: 1,
  limit: 10,
});
console.log(JSON.stringify({ candidates }, null, 2));
