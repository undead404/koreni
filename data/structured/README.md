# Koreni structured mentions

This corpus is generated from Koreni’s CSVs and table metadata under the [ODbL license](../../LICENSE.md).

- `mentions/<table_id>.csv` and `unresolved/<table_id>.csv` contain UTF-8 CSV. Empty cells represent missing values. Each file declares columns once, and additional source columns start with `extra:`.
- The filename and `source_row` identify the source table and its one-based CSV record position after the header. Quoted multiline cells are supported. Multiple mentions can share a source row.
- `tables/<table_id>.json` preserves table-level context and counts. `manifest.json` and `verification.json` record totals and verification.

```sh
node scripts/transform-mentions/transform.mjs
node scripts/transform-mentions/verify.mjs
```

Set `KORENI_STRUCTURED_OUTPUT` to a new directory for both commands to rebuild separately. The verifier checks every parsed input row and up to five seeded random samples per table.

The first two output columns are `source_row` and `mapping_status`. Blank rows are skipped without renumbering. Unsplit names and nonblank rows without a person remain searchable. Both citation fields are text. A new case clears the previous page. Blank citation cells inherit the previous value within the case. Prefer archival folios over printed pages, PDF pages, scans, filenames and direct image links. Keep missing references empty.

## New contributions

Missing page references and nonblank rows without an identified person appear in the PR report for review. Neither prevents conversion. Free-form `Атрибути` and notes are combined in source order, separated by a blank line. Other unmapped cells keep their original labels under `extra:`.

The **Structured contribution** check verifies every row of a new CSV before merge. The PR comment shows totals and the first five conversions, abbreviating long values. The standard template below receives a short confirmation. Contributors can use their own headings. If a converter is missing, a maintainer adds it in the contribution PR.

```csv
role,surname,given_name,middle_name,relationship,date,archive_case,page,note
```

The contribution check and ingestion load the same [converter](../../scripts/transform-mentions/clusters/) by [header hash](../../scripts/transform-mentions/source.mjs). The hash uses sorted, normalized headings, including repeats. Reordering columns reuses the converter. References identify repeated headings by occurrence. The importer attaches the table ID for attribution.

Run `node scripts/transform-mentions/generate-clusters.mjs` to draft missing files. It skips existing files. Check the draft against source rows, edit the hash file directly, and commit it with a focused test. Builds use the committed files.

Maintainers can invoke `$koreni-map-layout` with a PR number or table ID, and can run the check directly with `node scripts/transform-mentions/check-contribution.mjs <table-id>`.

After the workflows are available on `main` and the check has run, require **Structured contribution** in the GitHub rules for `main` and require reviewer approval for conversion changes. [GitHub required checks](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks)

If a normalization commit leaves the new run waiting for approval, approve it from the PR before merging. [GitHub workflow trigger behavior](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow)
