---
name: koreni-map-layout
description: Draft and verify a Koreni CSV converter for a header hash when a contribution PR needs layout support or its current mapping gets the source fields wrong.
---

Accept a contribution PR number or a table ID. Inspect the PR's CSV and metadata under `data/csv/` and `data/records/` from the contribution checkout. The historical rows are evidence for the mapping. Keep their original headers and values.

Run `node scripts/transform-mentions/check-contribution.mjs <table-id>`. Inspect the converter reported by the checker and other tables sharing its `clusterId(header)`. Check enough rows to understand name parts, roles and dates. Reuse a correct converter or repair it in place. If missing, run `node scripts/transform-mentions/generate-clusters.mjs` and inspect the draft for that hash. Include only relevant files in the PR.

Edit `scripts/transform-mentions/clusters/columns-<number>.mjs`. Selection uses only the hash of sorted normalized headings. Bind fields with `columnReference(columns)` from the module’s declared columns so reordered CSVs work. Duplicate headings use occurrence numbers. Prefer the mapping consumed by `createConverter` in `convert-row.mjs`. Keep custom logic in the same hash file. If identical shapes have ambiguous meanings, stop for review. Every nonblank row needs mentions or an unresolved row, and every populated source cell must remain traceable.

Add expected output for representative rows in a focused Vitest test. Cover reordered headings and the parsing detail that required the change. Run `yarn test --run scripts/transform-mentions` and the contribution checker. For a repair, check every affected table. For shared conversion changes, rebuild and verify the corpus using `data/structured/README.md`.

Summarize the mapping, its evidence, and any unresolved rows for maintainer review in the contribution PR. Follow `AGENTS.md` for commit authorization.
