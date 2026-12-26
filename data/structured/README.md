# Koreni structured mentions

This corpus is generated from Koreni’s CSVs and table metadata under the [ODbL license](../../LICENSE.md).

- `mentions/<table_id>.csv` and `unresolved/<table_id>.csv` contain UTF-8 CSV. Empty cells represent missing values. Each file declares columns once, and additional source columns start with `extra:`.
- The filename and `source_row` identify the source table and its one-based CSV record position after the header. Quoted multiline cells are supported. Multiple mentions can share a source row.
- `tables/<table_id>.json` preserves table-level context and counts. `manifest.json` and `verification.json` record totals and verification.

```sh
node scripts/transform-mentions/generate-clusters.mjs
node scripts/transform-mentions/transform.mjs
node scripts/transform-mentions/verify.mjs
```

When rebuilding into a clean directory, set `KORENI_STRUCTURED_OUTPUT` and `KORENI_STRUCTURED_CLUSTERS` to new paths for all three commands. The verifier checks every parsed input row and up to five seeded random samples per table.

The first two output columns are `source_row` and `mapping_status`. Blank rows are skipped without renumbering. Unsplit names and nonblank rows without a person remain searchable. Both citation fields are text. A new case clears the previous page. Blank citation cells inherit the previous value within the case. Prefer archival folios over printed pages, PDF pages, scans, filenames and direct image links. Keep missing references empty.

## New contributions

Missing page references and nonblank rows without an identified person appear in the PR report for review. Neither prevents conversion. Free-form `Атрибути` and notes are combined in source order, separated by a blank line. Other unmapped cells keep their original labels under `extra:`.

The **Structured contribution** check verifies every row of a new CSV before merge. For a reviewed layout, the PR comment shows the first five source rows and their converted mentions, plus totals for the whole table. Long preview values are abbreviated. An unfamiliar or ambiguous layout requires a maintainer to review the mapping in the contribution PR. Contributors can use their own headings. Maintainers map them to the nine fields below. A contribution that uses the following standard one-person-per-row template receives a short confirmation.

```csv
role,surname,given_name,middle_name,relationship,date,archive_case,page,note
```

[Reviewed layouts](../../scripts/transform-mentions/reviewed-layouts.mjs) match normalized headings in source order and may be restricted by locale. The mapping must work for every matching table. Unexpected headings or row widths fail conversion immediately. The ingestion pipeline attaches the table ID for attribution. After merge, structured ingestion uses the same mapping. Historical tables without a reviewed layout continue to use their generated cluster converters.

Maintainers can invoke `$koreni-map-layout` with a PR number or table ID, and can run the check directly with `node scripts/transform-mentions/check-contribution.mjs <table-id>`.

After the workflows are available on `main` and the check has run, require **Structured contribution** in the GitHub rules for `main` and require reviewer approval for conversion changes. [GitHub required checks](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks)

If a normalization commit leaves the new run waiting for approval, approve it from the PR before merging. [GitHub workflow trigger behavior](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow)
