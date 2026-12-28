import { createConverter } from '../convert-row.mjs';

export const columns = [
  "Прізвище",
  "Ім'я",
  "По батькові",
  "Стан/звання",
  "Населений пункт",
  "Волость",
  "Повіт",
  "Губернія",
  "Роль у записі",
  "Подія",
  "Дата",
  "Аркуш",
  "№ запису",
  "Примітка"
];
export const mapping = {
  "people": [
    {
      "primary": true,
      "fields": {
        "surname": [
          "[\"прізвище\",1]"
        ],
        "given_name": [
          "[\"ім'я\",1]"
        ],
        "middle_name": [
          "[\"по батькові\",1]"
        ],
        "role": [
          "[\"роль у записі\",1]"
        ]
      }
    }
  ],
  "eventColumns": [
    "[\"подія\",1]"
  ],
  "dateColumns": [
    "[\"дата\",1]"
  ],
  "notes": [
    "[\"примітка\",1]"
  ]
};

export function createTableConverter(header, tableId) {
  return createConverter(header, mapping, tableId);
}
