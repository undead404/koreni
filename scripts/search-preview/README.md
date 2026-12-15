# Structured search preview

The main Next.js app exposes the unlisted `/mentions-lab-7k4p/` route. It sends queries to Koreni’s existing API, which uses an index-scoped Meilisearch key on loopback. The page carries `noindex, nofollow` and is accessible to anyone with the URL.

[Structured CSV](../../data/structured/README.md) is the generated interchange format. The workflow regenerates and verifies it from the source of truth, then reconciles the two Meilisearch indexes over SSH using per-table fingerprints. It retries unfinished tables and prunes removed rows and tables. The existing public search has its own ingestion workflow.

## Local development

Place an official [Meilisearch binary](https://github.com/meilisearch/meilisearch/releases) at `build/koreni-search-preview/meilisearch` or set `KORENI_PREVIEW_MEILI_BIN`. Run these commands from the repository root.

```sh
node scripts/search-preview/local.mjs
```

In another terminal, start the API and then start Next.js in a third terminal.

```sh
STRUCTURED_SEARCH_READ_KEY="$(cat build/koreni-search-preview/structured-search-key)" yarn dev:server
```

```sh
NEXT_PUBLIC_API_SITE=http://localhost:4000 yarn dev
```

Open <http://localhost:3001/mentions-lab-7k4p/>. Set the API's `NEXT_PUBLIC_SITE` to the frontend origin if your local environment uses a different origin.

## VM setup

Run the following on the VM from a checkout containing these scripts. The server binary below is the pinned Meilisearch 1.59.0 Community release.

```sh
set -eu
case "$(uname -m)" in
  x86_64) artifact=meilisearch-linux-amd64; checksum=12c6169aea785dca2b3d8ae75299e05a840c45cf385b5615e974c33da5f63e8b ;;
  aarch64) artifact=meilisearch-linux-aarch64; checksum=657841931d4b6d944e74010eab586e9f3ef59398d1e001665aaf95e68f599e30 ;;
  *) printf '%s\n' 'Select the official Meilisearch binary for this architecture.' >&2; exit 1 ;;
esac
work=$(mktemp -d)
curl -fsSL "https://github.com/meilisearch/meilisearch/releases/download/v1.59.0/$artifact" -o "$work/$artifact"
printf '%s  %s\n' "$checksum" "$work/$artifact" | sha256sum -c -
sudo install -m 0755 "$work/$artifact" /usr/local/bin/koreni-meilisearch
id koreni-meili >/dev/null 2>&1 || sudo useradd --system --no-create-home --shell /usr/sbin/nologin koreni-meili
sudo install -d -o koreni-meili -g koreni-meili -m 0750 /var/lib/koreni-meili
if ! sudo test -s /etc/koreni-meili.env; then
  sudo install -m 0600 /dev/null /etc/koreni-meili.env
  printf 'MEILI_MASTER_KEY=%s\n' "$(openssl rand -hex 32)" | sudo tee /etc/koreni-meili.env >/dev/null
fi
sudo tee /etc/systemd/system/koreni-meili.service >/dev/null <<'UNIT'
[Unit]
Description=Koreni structured search
After=network.target

[Service]
User=koreni-meili
Group=koreni-meili
EnvironmentFile=/etc/koreni-meili.env
Environment=MEILI_ENV=production
Environment=MEILI_HTTP_ADDR=127.0.0.1:7700
Environment=MEILI_DB_PATH=/var/lib/koreni-meili/index
Environment=MEILI_NO_ANALYTICS=true
Environment=MEILI_MAX_INDEXING_MEMORY=512MiB
Environment=MEILI_MAX_INDEXING_THREADS=2
WorkingDirectory=/var/lib/koreni-meili
ExecStart=/usr/local/bin/koreni-meilisearch
Restart=on-failure

[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload
sudo systemctl enable --now koreni-meili
curl -fsS --retry 10 --retry-connrefused http://127.0.0.1:7700/health
MEILI_MASTER_KEY="$(sudo sed -n 's/^MEILI_MASTER_KEY=//p' /etc/koreni-meili.env)" node scripts/search-preview/bootstrap.mjs
```

The bootstrap command creates `koreni_structured_mentions` and `koreni_structured_tables` and applies their settings. To create scoped keys, run this one time on the VM with Node.js 22 from the same checkout.

```sh
umask 077
MEILI_MASTER_KEY="$(sudo sed -n 's/^MEILI_MASTER_KEY=//p' /etc/koreni-meili.env)" node --input-type=module <<'JS'
import { writeFileSync } from 'node:fs';
import { mentionsIndex, tablesIndex, meiliOrigin } from './scripts/search-preview/config.mjs';
import { createMeiliClient } from './scripts/search-preview/meili.mjs';
const request = createMeiliClient(meiliOrigin, process.env.MEILI_MASTER_KEY);
for (const [name, actions] of [
  ['READ', ['search']],
  ['WRITE', ['documents.get', 'documents.add', 'documents.delete', 'tasks.get']],
]) {
  const { key } = await request('/keys', {
    method: 'POST',
    body: { name: 'Koreni structured search ' + name, actions, indexes: [mentionsIndex, tablesIndex], expiresAt: null },
  });
  writeFileSync('structured-search-' + name.toLowerCase() + '.key', key + '\n', { flag: 'wx', mode: 0o600 });
}
JS
```

Set the GitHub repository secrets `STRUCTURED_SEARCH_READ_KEY` and `STRUCTURED_SEARCH_WRITE_KEY` from those two files via a trusted session. Set `STRUCTURED_SEARCH_KNOWN_HOSTS` to the VM’s verified SSH host entry, using the same host as the existing `SERVER_IP` variable. The ingestion workflow also uses the existing `SSH_PRIVATE_KEY` and `SSH_USERNAME` secrets. Enable the repository variable `STRUCTURED_SEARCH_ENABLED=true`, then run **Structured Search Ingestion** and **Check, Build, Deploy** on `main`. The deploy workflow passes the read key to the existing Koreni API service. No Nginx configuration is needed.
