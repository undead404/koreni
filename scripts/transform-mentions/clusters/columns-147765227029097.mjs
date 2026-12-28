import { createConverter } from '../convert-row.mjs';

export const columns = [
  "role",
  "surname",
  "given_name",
  "middle_name",
  "relationship",
  "date",
  "archive_case",
  "page",
  "note"
];
export const isStandard = true;
export const mapping = {
  "people": [
    {
      "primary": true,
      "fields": {
        "surname": [
          "[\"surname\",1]"
        ],
        "given_name": [
          "[\"given_name\",1]"
        ],
        "middle_name": [
          "[\"middle_name\",1]"
        ],
        "role": [
          "[\"role\",1]"
        ]
      }
    }
  ],
  "dateColumns": [
    "[\"date\",1]"
  ],
  "relationshipColumns": [
    "[\"relationship\",1]"
  ],
  "notes": [
    "[\"note\",1]"
  ]
};

export function createTableConverter(header, tableId) {
  return createConverter(header, mapping, tableId);
}
