import { useEffect, useRef } from 'react';

import scrollOnce from '../helpers/scroll-once';

import IndexTableCell from './index-table-cell';

export interface IndexTableRowProperties {
  data: Record<string, unknown>;
  id: string;
  isTarget: boolean;
  matchedTokens: string[];
  onScrollMissed?: () => void;
}

export default function IndexTableRow({
  id,
  isTarget,
  data,
  matchedTokens,
  onScrollMissed,
}: IndexTableRowProperties) {
  const rowReference = useRef<HTMLTableRowElement>(null);
  const reportedMissingMark = useRef(false);

  useEffect(() => {
    const row = rowReference.current;
    if (!isTarget || !row || row.querySelector('mark')) return;

    scrollOnce(row);
    if (onScrollMissed && matchedTokens.length > 0 && !reportedMissingMark.current) {
      reportedMissingMark.current = true;
      onScrollMissed();
    }
  }, [isTarget, matchedTokens, onScrollMissed]);

  return (
    <tr id={id} ref={rowReference}>
      {Object.values(data).map((value, index) => (
        <IndexTableCell
          key={index}
          isInTarget={isTarget}
          matchedTokens={matchedTokens}
          value={value}
        />
      ))}
    </tr>
  );
}
