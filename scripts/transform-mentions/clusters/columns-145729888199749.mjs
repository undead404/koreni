import { createConverter } from '../convert-row.mjs';
import { columnReference } from '../source.mjs';

export const columns = [
  "Рік",
  "Подія",
  "Дата події",
  "Дата акту",
  "Номер запису",
  "Роль",
  "Прізвище",
  "Ім'я",
  "По батькові",
  "Стать",
  "Вік/дата",
  "Стан",
  "Сімейний стан",
  "Сумнів",
  "Примітка",
  "Скан (зображення)",
  "Текст запису"
];
export const mapping = {
  "people": [
    {
      "role": null,
      "fields": {
        "role": [
          "[\"роль\",1]"
        ],
        "surname": [
          "[\"прізвище\",1]"
        ],
        "given_name": [
          "[\"ім'я\",1]"
        ],
        "middle_name": [
          "[\"по батькові\",1]"
        ]
      },
      "attributes": [],
      "primary": true,
      "combinedMode": "standard",
      "nameOrder": "surname-first"
    }
  ],
  "dateColumns": [
    "[\"дата події\",1]",
    "[\"рік\",1]"
  ],
  "notes": [
    "[\"примітка\",1]"
  ]
};

export function createTableConverter(header, tableId) {
  const rowRole = header[columnReference(header).indexOf(mapping.people[0].fields.role[0])];
  const convert = createConverter(header, mapping, tableId);
  return (row, sourceRow) => {
    const result = convert(row, sourceRow);
    const [mention] = result.mentions;
    if (mention?.role === 'Основна') {
      mention.attributes[rowRole] = mention.role;
      mention.role = null;
    }
    return result;
  };
}
