const REPLACEMENTS = Object.entries({
  Ѣ: 'Е',
  ѣ: 'е',
  Ѳ: 'Ф',
  ѳ: 'ф',
  І: 'И',
  і: 'и',
  Ѵ: 'И',
  ѵ: 'и',
  ξ: 'кс',
});

export function modernizeRussianCsv(csv: string): string {
  const bodyStart = csv.indexOf('\n') + 1;
  if (bodyStart === 0) return csv;

  const body = csv.slice(bodyStart);
  if (!/[ѢѣѲѳѴѵ]/u.test(body)) return csv;

  const modernizedBody = body.replaceAll(
    /[\p{Script=Cyrillic}\p{Mark}ξ]+/gu,
    (word) => {
      let modernized = word;
      for (const [oldLetter, newLetter] of REPLACEMENTS) {
        modernized = modernized.replaceAll(oldLetter, () => newLetter);
      }
      return modernized.replace(/[Ъъ]$/u, '');
    },
  );

  return csv.slice(0, bodyStart) + modernizedBody;
}
