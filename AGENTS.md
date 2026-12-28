# Koreni

- For frontend code, follow [CONVENTIONS.md](CONVENTIONS.md). Default to React Server Components and omit `.js` suffixes on local imports. For Next.js API or behavior questions, consult the installed version's docs in `node_modules/next/dist/docs/`.
- For code under `src/server/`, follow the [server conventions](src/server/CONVENTIONS.md). Use `.js` suffixes on local runtime imports and keep React directives out of the server.
- When working on tests, read [frontend testing conventions](TESTING_CONVENTIONS.md) or [server testing conventions](src/server/TESTING_CONVENTIONS.md). For React search or URL state changes, handle debouncing and routing races and cover them in the relevant tests.
- Look up relevant product contracts in `specs/` and `src/server/specs/`. Read only the specs relevant to the task. When asked to write a spec, use Markdown in the directory for the affected area.
- Run the narrowest relevant checks and report the results. See the [verification commands](docs/agent-setup.md#verification) for frontend and server entry points.
- Use Yarn to inspect or change dependencies. Avoid reading or editing `yarn.lock` as plain text.
- Commit only with explicit user authorization. An explicit `$koreni-commit` request or OpenCode `/commit` invocation in Build authorizes committing staged changes. Automatic skill selection grants no authorization.
- Explicitly invoking `$koreni-review-data-pr` or `/review-data-pr` authorizes the review commits and one final fast-forward push to that PR's head branch after all checks pass.
