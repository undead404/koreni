---
name: koreni-map-layout
description: Draft and verify a reviewed Koreni CSV layout mapping when a contribution PR needs layout support or its current mapping gets the source fields wrong.
---

Accept a contribution PR number or a table ID. Inspect the PR's CSV and metadata under `data/csv/` and `data/records/` from the contribution checkout. The historical rows are evidence for the mapping. Keep their original headers and values.

Run `node scripts/transform-mentions/check-contribution.mjs <table-id>` to see the normalized headers, review status, or current preview. Check adjacent layouts in `scripts/transform-mentions/reviewed-layouts.mjs` and look for relevant rules in `derive-mapping.mjs`. Inspect enough rows to understand name parts, participant roles, and dates. Flag any interpretation the source cannot resolve.

Register the reviewed layout in `reviewed-layouts.mjs` using the source's column order. `columnReference(header)` in `source.mjs` gives each physical column a stable reference, including blank headings and duplicates. Prefer the mapping consumed by `createConverter` in `convert-row.mjs`. Use a dedicated converter only if that mapping cannot express the transformation. Match the entire ordered normalized header. Fail immediately on unexpected headers or row widths. Keep table IDs out of layout selection and conversion rules. If identical shapes have ambiguous meanings, stop for review. Every converted row needs mentions or an unresolved row, and every populated source cell must remain traceable.

Add expected output for representative rows in a focused Vitest test. Cover the ambiguity or parsing detail that required the new layout. Run the focused test and the contribution checker. Changes to shared conversion logic also need a fresh corpus build and verification using the commands in `data/structured/README.md`.

Summarize the mapping, its evidence, and any unresolved rows for maintainer review in the contribution PR. Follow `AGENTS.md` for commit authorization.
