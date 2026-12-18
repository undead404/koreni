# Agent setup

Open Codex or OpenCode V2 at the repository root and describe the outcome you want. Both read [AGENTS.md](../AGENTS.md). Use ordinary requests for implementation, diagnosis, or review. For larger changes, ask for a plan or use Codex's `/plan` or OpenCode's Plan mode. Existing specs can be implemented directly in either client. [Codex commands](https://learn.chatgpt.com/docs/developer-commands) · [OpenCode agents](https://opencode.ai/docs/agents/)

OpenCode uses its built-in Build agent with the repository's existing edit and shell rules. Plan, Investigate, Verify, and Vision retain their own tool permissions. Model selection comes from the client. In Codex, use `/review` for a dedicated diff review and the client's permission controls for read-only sessions. [Codex review](https://learn.chatgpt.com/docs/code-review) · [OpenCode permissions](https://opencode.ai/docs/permissions/)

When you want a commit of staged changes, explicitly invoke `$koreni-commit` in Codex or `/commit` in OpenCode Build.

## Verification

Run commands from the repository root. Append a test file path to narrow a Vitest run.

| Check                     | Command                                  |
| ------------------------- | ---------------------------------------- |
| Frontend tests            | `yarn test --run`                        |
| Server tests              | `yarn exec vitest run --root src/server` |
| Frontend and server types | `yarn typecheck`                         |
| ESLint                    | `yarn lint`                              |
| Stylelint                 | `yarn lint:css`                          |

The [PR workflow](../.github/workflows/check-pr.yml) supplies example environment values for both test suites. For an explicitly requested auto-fix, run ESLint or Stylelint with `--fix` and the affected paths.

## Optional tools

- **Playwright CLI** for checking the real browser when changes affect search, URL synchronization, forms, or keyboard interaction. The upstream CLI includes a skill for using it from an agent. [Microsoft Playwright CLI](https://github.com/microsoft/playwright-cli#installing-skills)
- **Vercel React best practices** for a focused React or Next.js performance audit. Use the bundled Next.js docs for version-specific API behavior. [Vercel agent skills](https://github.com/vercel-labs/agent-skills#react-best-practices) · [Next.js bundled docs](https://nextjs.org/docs/app/guides/ai-agents)
