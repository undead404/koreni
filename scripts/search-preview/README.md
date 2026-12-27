# Structured search preview

The main Next.js app exposes the unlisted `/mentions-lab-7k4p/` route. It sends queries to Koreni’s existing API, which uses an index-scoped Meilisearch key on loopback. The page carries `noindex, nofollow` and is accessible to anyone with the URL.

[Structured CSV](../../data/structured/README.md) is the generated interchange format. The workflow regenerates and verifies it from the source of truth, then reconciles the two Meilisearch indexes over SSH using per-table fingerprints. It retries unfinished tables and prunes removed rows and tables. The existing public search has its own ingestion workflow.

Each indexed mention inherits its source table’s point as Meilisearch `_geo`, ready for distance sorting and geographic filters. The generated CSV keeps coordinates in the table metadata. The preview searches the typed spelling across eligible tables and sends Polish, Ukrainian, and Russian transliterations to their respective table languages. Meilisearch merges those queries for pagination and facet counts. Results display the spellings in the source.

The nine structured fields include `archive_case` and `page`. Missing references stay searchable. The case and page belong to the source row. The page used by the table link is calculated independently for navigation. Before syncing a previous installation, apply the updated settings with `node scripts/search-preview/bootstrap.mjs` using the host master key. Rebuild the CSVs and verify them before ingestion. The projection fingerprint refreshes every table on the next sync.

## Local development

From the repository root, start the frontend, API, and search preview together.

```sh
yarn dev:all
```

On macOS, `brew install meilisearch` puts the binary on your `PATH`. The launcher also accepts an [official release binary](https://github.com/meilisearch/meilisearch/releases) at `build/koreni-search-preview/meilisearch` or an executable selected with `KORENI_PREVIEW_MEILI_BIN`. With no binary available, `yarn dev:all` starts the frontend and API and prints the setup hint.

Open [the local preview](http://localhost:3001/mentions-lab-7k4p/) after `Structured index ready` appears. The launcher uses `127.0.0.1:7700`, creates the local read key, and passes it to the API. The first run generates the structured CSV if needed and indexes it in the background. Subsequent runs reuse the CSV and on-disk index. Stop the stack with Ctrl+C.

The place filter searches Koreni’s source locations locally. To also search the LocationIQ gazetteer, set `NEXT_PUBLIC_LOCATIONIQ_KEY` in `.env` to a browser token that allows your local origin, then restart the frontend.

Override `KORENI_PREVIEW_MEILI_PORT` if port 7700 is in use. When changing Meilisearch versions, select a fresh `KORENI_PREVIEW_STATE_DIR` to build a separate index. To refresh the CSV after changing source tables, use the [corpus generation commands](../../data/structured/README.md) and restart the stack.

For Meilisearch by itself, run `yarn dev:all --meilisearch-only`.

## VM setup and recovery

Run the [setup script](setup-vm.sh) on the Linux VM from a current Koreni checkout with Node.js 22 and `sudo` available.

```sh
bash scripts/search-preview/setup-vm.sh
```

It verifies and installs Meilisearch 1.60.1 Community, enables the `koreni-meili` systemd service on `127.0.0.1:7700`, and configures the `koreni_structured_mentions` and `koreni_structured_tables` indexes. Check the service with `sudo systemctl status koreni-meili` or `curl -fsS http://127.0.0.1:7700/health`.

Store these values under **Settings → Secrets and variables → Actions** in the Koreni repository.

| Kind | Name | Value |
| --- | --- | --- |
| Secret | `STRUCTURED_SEARCH_READ_KEY` | VM file `~/.koreni-meili-setup/read.key` |
| Secret | `STRUCTURED_SEARCH_WRITE_KEY` | VM file `~/.koreni-meili-setup/write.key` |
| Secret | `STRUCTURED_SEARCH_KNOWN_HOSTS` | A verified SSH `known_hosts` entry beginning with the exact value of `SERVER_IP` |
| Variable | `STRUCTURED_SEARCH_ENABLED` | `true` |

Use the existing `SERVER_IP` variable and `SSH_USERNAME` and `SSH_PRIVATE_KEY` secrets, or update them for the replacement VM. The deploy account needs to accept SSH local forwarding to `127.0.0.1:7700`. On a trusted VM session, read `/etc/ssh/ssh_host_ed25519_key.pub` for the public key and put `SERVER_IP` before its key type and key data to form the entry.

Run **Structured Search Ingestion** on `main` to rebuild the indexes from the repository, then run **Check, Build, Deploy** on `main` to install the read key in the Koreni API environment. The existing Nginx configuration routes the preview to the API. After both workflows succeed, open `/mentions-lab-7k4p/` and search for `Ajzenberg` to verify results and facets.

On an existing VM, apply updated index settings from the current checkout before running ingestion. The projection version in the table fingerprint makes the next sync refresh all previously indexed documents once, removing any stored transliterations and retaining the geographic coordinates. Later changes to transliteration rules take effect with the app update.

```sh
MEILI_MASTER_KEY="$(sudo sed -n 's/^MEILI_MASTER_KEY=//p' /etc/koreni-meili.env)" \
  node scripts/search-preview/bootstrap.mjs
```

The Git checkout contains the setup and source data needed to rebuild the preview. For a fresh VM, generate new keys with the script and replace the GitHub secrets. If you restore the old index at `/var/lib/koreni-meili/index`, restore its matching master key from `/etc/koreni-meili.env` from a protected backup and use keys issued by that instance. If you rebuild an empty index with an old home directory, move any leftover `~/.koreni-meili-setup` key files aside before running setup so it creates fresh keys.
