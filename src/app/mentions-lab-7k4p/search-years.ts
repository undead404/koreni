export function isYear(value: string) {
  return value === '' || /^(?:1\d{3}|20\d{2})$/u.test(value);
}

export function normalizeSearchYears(from: string, to: string) {
  const yearFrom = isYear(from) ? from : '';
  const yearTo = isYear(to) && to >= yearFrom ? to : '';
  return { yearFrom, yearTo };
}
