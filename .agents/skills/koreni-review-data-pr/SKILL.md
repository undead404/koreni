---
name: koreni-review-data-pr
description: Review and finish a Koreni archival data contribution PR by number or URL.
disable-model-invocation: true
---

Use only on explicit request. Read AGENTS.md and applicable conventions. Use this skill from the maintainer checkout throughout the run. A dry run or local-only request overrides the corresponding write steps.

1. Resolve the open PR, base main, head repository, branch and SHA. Fetch current main and the actual head. Inspect the diff before executing repository code. Expect one new data/records YAML and one data/csv CSV. Stop on unrelated changes, conflicts or uncertain scope. Use a clean isolated worktree at the verified head, preserving local edits. Merge current main into it locally, committing the merge if needed. Keep the fetched main SHA as the validation base.
2. Run `yarn data:validate <base-sha>` and `node scripts/transform-mentions/check-contribution.mjs <id>` after merging. Record the layout, status and preview. An unsupported layout is work for step 4. Resolve data errors with the maintainer before converter work.
3. Choose the ID below. If a rename is needed, check for collisions and stale references, rename only data/records/<id>.yaml and change its top-level id to exactly the filename stem, including case. Preserve the CSV name and tableFilePath. Review and commit the rename separately. Recheck the exact match and rerun validation against the fetched main SHA (the validator compares committed files). Stop on failures.
4. Only after the data is settled, validated and committed, rerun the checker with the final ID. Reuse a correct reviewed converter. For missing or incorrect support, delegate to a subagent when available, otherwise work locally. Give it the isolated checkout, final ID and `.agents/skills/koreni-map-layout/SKILL.md`. Request a reusable mapping or repair with focused tests, leaving commits and pushes to the parent. Inspect identical layouts before adding a mapping. Reject ambiguity and unexpected shapes. If meaning cannot be established, report the blocker. Review the diff and tests, run the mapping skill's verification, and commit verified converter changes separately.
5. Repeat validation against main and the contribution check. Require ready or standard. Inspect totals, first five conversions, unresolved rows and case/page coverage. Report missing citations and unresolved rows. Inspect the full diff against main, ensure a clean worktree and recheck remote main and PR head. Stop if either moved, checks failed, or a decision is outstanding. Push HEAD once to the original PR head branch with a normal fast-forward push. Verify the remote SHA. Report evidence, ID decision, checks, commits and push status. Leave GitHub review and merge decisions to the maintainer.

## Choosing the ID

Inspect nearby data/records filenames for archive capitalization, transliteration and qualifier order. Use hyphens between components. Preserve mixed case. Check uniqueness across existing IDs.

- One code. Look up the exact case in [Duck Archive](https://inspector.duckarchive.com/) using /api/catalog/<archive>/<fond>/<inventory>/<case> with URL-encoded components. Verify full_code. Compare the catalogue title, years, places and record kinds with the YAML and actual CSV coverage. If the index appears complete, transliterate just the code, e.g. DAKrO-707-1-1. For a clear subset append distinguishing qualifiers such as settlement, years or record kind, e.g. DAZhO-R5069-3-485-Babushky-birth.
- Several codes. Keep the longest common prefix of whole archival components and append what unites the indexed records. See DAKO-384-10-Yareshky. Avoid partial number matches.
- If evidence is missing, coverage is ambiguous or the ID collides, show the proposed ID and reason, then wait for a decision before renaming, delegating or pushing.
