#!/usr/bin/env bash
set -euo pipefail

# Usage: bash scripts/search-preview/setup-vm.sh [/path/to/koreni]
repo_root=${1:-$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)}
cd -- "$repo_root"

if [[ ! -f scripts/search-preview/bootstrap.mjs ]]; then
  printf '%s\n' 'Pass the path to a current Koreni checkout.' >&2
  exit 1
fi
node --version >/dev/null
sudo -v

version=1.60.1
case "$(uname -m)" in
  x86_64)
    artifact=meilisearch-linux-amd64
    checksum=26c0be1309175050ce9b4d86b0f7653575af77595c1c4504a9892c1d1ecf7a27
    ;;
  aarch64)
    artifact=meilisearch-linux-aarch64
    checksum=c5a527e4b6eef3e1e31d557439388669711a4443f978899349cb50d8a47772a1
    ;;
  *)
    printf 'Unsupported Linux architecture: %s\n' "$(uname -m)" >&2
    exit 1
    ;;
esac

db_version_file=/var/lib/koreni-meili/index/VERSION
if sudo test -f "$db_version_file"; then
  db_version=$(sudo cat "$db_version_file")
  if [[ "$db_version" != "$version" ]]; then
    printf 'The existing Meilisearch database is %s. Migrate it before installing %s.\n' "$db_version" "$version" >&2
    exit 1
  fi
fi

work_dir=$(mktemp -d)
trap 'rm -f "$work_dir/$artifact"; rmdir "$work_dir"' EXIT
curl --fail --silent --show-error --location \
  "https://github.com/meilisearch/meilisearch/releases/download/v${version}/${artifact}" \
  --output "$work_dir/$artifact"
printf '%s  %s\n' "$checksum" "$work_dir/$artifact" | sha256sum --check -
sudo install -m 0755 "$work_dir/$artifact" /usr/local/bin/koreni-meilisearch

if ! id koreni-meili >/dev/null 2>&1; then
  sudo useradd --system --user-group --no-create-home \
    --shell /usr/sbin/nologin koreni-meili
fi
sudo install -d -o koreni-meili -g koreni-meili -m 0750 /var/lib/koreni-meili

if ! sudo test -s /etc/koreni-meili.env; then
  master_key=$(openssl rand -hex 32)
  sudo install -m 0600 /dev/null /etc/koreni-meili.env
  printf 'MEILI_MASTER_KEY=%s\n' "$master_key" |
    sudo tee /etc/koreni-meili.env >/dev/null
  unset master_key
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
curl --fail --silent --show-error --retry 10 --retry-connrefused \
  http://127.0.0.1:7700/health
printf '\n'

umask 077
export KORENI_KEY_DIR="$HOME/.koreni-meili-setup"
export KORENI_PREVIEW_MEILI_PORT=7700
export KORENI_MEILI_VERSION="$version"
install -d -m 0700 "$KORENI_KEY_DIR"
MEILI_MASTER_KEY=$(sudo sed -n 's/^MEILI_MASTER_KEY=//p' /etc/koreni-meili.env)
: "${MEILI_MASTER_KEY:?Missing Meilisearch master key}"
export MEILI_MASTER_KEY

node --input-type=module <<'JS'
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { meiliOrigin, mentionsIndex, tablesIndex } from './scripts/search-preview/config.mjs';
import { initializeIndexes } from './scripts/search-preview/indexes.mjs';
import { createMeiliClient } from './scripts/search-preview/meili.mjs';

const request = createMeiliClient(meiliOrigin, process.env.MEILI_MASTER_KEY);
const { pkgVersion } = await request('/version');
if (pkgVersion !== process.env.KORENI_MEILI_VERSION) {
  throw new Error(`Expected Meilisearch ${process.env.KORENI_MEILI_VERSION}, found ${pkgVersion}`);
}

await initializeIndexes(request);

for (const [name, actions] of [
  ['read', ['search']],
  ['write', ['documents.get', 'documents.add', 'documents.delete', 'tasks.get']],
]) {
  const file = join(process.env.KORENI_KEY_DIR, `${name}.key`);
  if (existsSync(file)) continue;

  const { key } = await request('/keys', {
    method: 'POST',
    body: {
      name: `Koreni structured search ${name}`,
      actions,
      indexes: [mentionsIndex, tablesIndex],
      expiresAt: null,
    },
  });
  writeFileSync(file, `${key}\n`, { flag: 'wx', mode: 0o600 });
}

console.log(`Meilisearch ${pkgVersion} is ready with indexes ${mentionsIndex} and ${tablesIndex}.`);
JS

unset MEILI_MASTER_KEY
printf 'GitHub secret STRUCTURED_SEARCH_READ_KEY  <- %s/read.key\n' "$KORENI_KEY_DIR"
printf 'GitHub secret STRUCTURED_SEARCH_WRITE_KEY <- %s/write.key\n' "$KORENI_KEY_DIR"
