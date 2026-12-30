import fs from 'node:fs';
import path from 'node:path';

import yaml from 'yaml';

import { indexationTableSchema } from './schema/indexation-table.js';
import environment from './environment.js';
import { formatReport } from './format-report.js';

const ROOT_FOLDER = path.resolve('../../');
const filesListPath = path.join(ROOT_FOLDER, 'added_files.txt');
console.log(filesListPath);
if (!fs.existsSync(filesListPath)) {
  console.error('Файл доданих файлів не знайдено');
  process.exit(1);
}

const addedFiles = fs
  .readFileSync(filesListPath, 'utf8')
  .split('\n')
  .map((f) => f.trim())
  .filter(Boolean);

if (addedFiles.length === 0) {
  process.exit(0);
}
console.log(addedFiles);

const tables = [];

for (const file of addedFiles) {
  try {
    const content = fs.readFileSync(path.join(ROOT_FOLDER, file), 'utf8');
    const data = yaml.parse(content) as unknown;

    tables.push(indexationTableSchema.parse(data));
  } catch (error) {
    console.error(`Помилка читання ${file}:`, error);
    // process.exit(1);
  }
}

if (tables.length === 0) {
  process.exit(0);
}

const finalMessage = formatReport(tables);

const response = await fetch(
  `https://api.telegram.org/bot${environment.TELEGRAM_BOT_TOKEN}/sendMessage`,
  {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: environment.TELEGRAM_CHAT_ID,
      text: finalMessage,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    }),
  },
);

if (!response.ok) {
  const error = await response.text();
  console.error('Помилка Telegram API:', error);
  process.exit(1);
}
