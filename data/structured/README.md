# Koreni structured mentions

This corpus is generated from Koreni’s CSVs and table metadata under the [ODbL license](../../LICENSE.md).

- `mentions/<table_id>.csv` and `unresolved/<table_id>.csv` contain UTF-8 CSV. Empty cells represent missing values. Each file declares columns once, and additional source columns start with `attribute:`.
- The filename and `source_row` identify the source table and its one-based CSV record position after the header. Quoted multiline cells are supported. Multiple mentions can share a source row.
- `tables/<table_id>.json` preserves table-level context and counts. `manifest.json` and `verification.json` record totals and verification.

```sh
node scripts/transform-mentions/generate-clusters.mjs
node scripts/transform-mentions/transform.mjs
node scripts/transform-mentions/verify.mjs
```

When rebuilding into a clean directory, set `KORENI_STRUCTURED_OUTPUT` and `KORENI_STRUCTURED_CLUSTERS` to new paths for all three commands. The verifier checks every parsed input row and up to five seeded random samples per table.
