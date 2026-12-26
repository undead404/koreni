---
name: koreni-review-data-pr
description: Review and finish a Koreni archival data contribution PR by number or URL.
disable-model-invocation: true
---

Use only on explicit request. Read AGENTS.md and applicable conventions. Use this skill from the maintainer checkout throughout the run. A dry run or local-only request overrides the corresponding write steps.

1. First, verify the maintainer checkout is on `main` and run `git pull --ff-only origin main`. Stop if the branch differs, the pull fails, or local HEAD differs from the fetched main SHA. Record that SHA as the validation base. Resolve the open PR, confirm it targets `main`, identify its head repository, branch and SHA, and fetch the actual head. Inspect the diff before executing repository code. Expect one new data/records YAML and one data/csv CSV. Stop on unrelated changes, conflicts or uncertain scope. Use a clean isolated worktree at the verified head, preserving local edits. Merge the recorded main SHA into it locally, committing the merge if needed.
2. Run `yarn data:validate <base-sha>` and `node scripts/transform-mentions/check-contribution.mjs <id>` after merging. Record the converter path, status and preview. A missing converter is work for step 4. Resolve data errors with the maintainer before converter work.
3. Check the title against the coordinates first. Stop for human review if the place is unclear. Then review the YAML title and choose the ID using the guidance below. If a rename is needed, check for collisions and stale references, rename only data/records/<id>.yaml and change its top-level id to exactly the filename stem, including case. Preserve the CSV name and tableFilePath. Review and commit any title and ID edits together, separately from converter work. Recheck the exact match and rerun validation against the fetched main SHA (the validator compares committed files). Stop on failures.
4. Only after the data is settled, validated and committed, rerun the checker with the final ID. Reuse the converter selected by the header hash when correct. For missing or incorrect support, delegate to a subagent when available, otherwise work locally. Give it the isolated checkout, final ID and `.agents/skills/koreni-map-layout/SKILL.md`. Request a reusable mapping or repair with focused tests, leaving commits and pushes to the parent. Inspect tables sharing the hash before changing a converter. Reject ambiguity and unexpected shapes. If meaning cannot be established, report the blocker. Review the diff and tests, run the mapping skill's verification, and commit verified converter changes separately.
5. Repeat validation against main and the contribution check. Require ready or standard. Inspect totals, first five conversions, unresolved rows and case/page coverage. Report missing citations and unresolved rows. Inspect the full diff against main, ensure a clean worktree and recheck remote main and PR head. Stop if either moved, checks failed, or a decision is outstanding. Push HEAD once to the original PR head branch with a normal fast-forward push. Verify the remote SHA. Report evidence, title and ID decisions, checks, commits and push status. Leave GitHub review and merge decisions to the maintainer.

## Reviewing the YAML title

Read the PR title and description, submitted metadata and CSV for explicit disclosures of AI use in producing the index. A disclosure anywhere in the submission, including an existing marker, requires exactly one `[ШІ] ` at the very start of the parsed YAML `title` (Cyrillic І and one ordinary space). Move a misplaced marker to the front, normalize variants and quote the YAML value. Preserve the rest of the wording. Before committing, verify the parsed value with `/^\[ШІ\] (?!\[ШІ\])\S/u.test(title)`. Avoid inferring AI use from style or incidental mentions in source records.

For a single settlement, start with its Ukrainian name in the nominative after any required prefix. Rewrite narrative openings accordingly, preserving the contributor's meaning and terminology. Omit inapplicable parts and their punctuation. Keep other clear stylistic variations.

`Settlement (clarifier), population subset – nature of records, year or year range`

- **Former settlement:** Always include a clarifier, even for a unique name. For a merger use the absorbing settlement's name, e.g. `Шостаківка (Шаргород) – список інвалідів війни, 1949`. For a vanished settlement without a successor use the closest modern administrative unit covering its former site.
- **Existing settlement:** Add a clarifier when readers could reasonably confuse same-name places. A prominent city can stand alone when its namesake is a small village. Use `Копистирин` alone. `Лозова` needs a clarifier. Multiple indexes of one place count once.
- For administrative clarifiers use the closest modern parent as an adjective, e.g. `Писарівка (Шаргородська)` for a hromada or `Жмеринський` for a raion.
- Include a population subset only when the index covers a specific group. In genealogical indexes, `загуляки` means people recorded far from their place of registration or residence. Keep the term and omit a redundant gloss. When the group and year suffice, use the short form `[ШІ] Нікополь, загуляки – 1878` if AI use is disclosed.

Check the supplied coordinates against the historical place and current settlement register. From the trusted maintainer checkout run `node --env-file-if-exists=.env .agents/skills/koreni-review-data-pr/scripts/check-place.mjs <absolute-yaml-path> "<settlement>"` with the bare Ukrainian name. This uses NEXT_PUBLIC_LOCATIONIQ_KEY for a reverse lookup and a Ukraine-wide name search. Treat the nearest feature and limited search results as leads. Verify mergers, renamings and same-name places using administrative records or maps. A missing result alone cannot establish disappearance or uniqueness. If credentials are unavailable, use the register and maps directly.

**Human review required** when the title and coordinates cannot be confidently reconciled. For example, if the title says `Шостаківка` and the reverse lookup returns `Шаргород`, flag the discrepancy. A nearby label alone neither proves a merger nor justifies changing the title or coordinates. Show the submitted title, coordinates, returned label, relevant sources and any proposed interpretation. Ask the maintainer to confirm the intended place. Wait for their decision before editing metadata, starting converter work or pushing.

## Choosing the ID

Inspect nearby data/records filenames for archive capitalization, transliteration and qualifier order. Use hyphens between components. Preserve mixed case. Check uniqueness across existing IDs.

- One code. Look up the exact case in [Duck Archive](https://inspector.duckarchive.com/) using /api/catalog/<archive>/<fond>/<inventory>/<case> with URL-encoded components. Verify full_code. Compare the catalogue title, years, places and record kinds with the YAML and actual CSV coverage. If the index appears complete, transliterate just the code, e.g. DAKrO-707-1-1. For a clear subset append distinguishing qualifiers such as settlement, years or record kind, e.g. DAZhO-R5069-3-485-Babushky-birth.
- Several codes. Keep the longest common prefix of whole archival components and append what unites the indexed records. See DAKO-384-10-Yareshky. Avoid partial number matches.
- If evidence is missing, coverage is ambiguous or the ID collides, show the proposed ID and reason, then wait for a decision before renaming, delegating or pushing.
