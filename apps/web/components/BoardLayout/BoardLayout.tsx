import { Card } from '@/components/Card/Card';
import { Hand } from '@/components/Hand/Hand';
import { PassScreen } from '@/components/PassScreen/PassScreen';
import { Pile } from '@/components/Pile/Pile';
import { Window } from '@/components/Window/Window';
import type { BoardSnapshot, PilePublic, UiCard } from '@/lib/uiTypes';

import styles from './BoardLayout.module.css';

type BoardLayoutProps = {
  snapshot: BoardSnapshot;
  showPassScreen?: boolean;
  onPassContinue?: () => void;
};

function scratchCards(piles: UiCard[][]): UiCard[] {
  const top = piles.find((pile) => pile.length > 0);
  return top ?? [];
}

function TablePile({ label, pile }: { label: string; pile: PilePublic }) {
  if (pile.count === 0) {
    return <Pile cards={[]} label={label} />;
  }

  if (pile.top) {
    const under = pile.count > 1 ? Array.from({ length: pile.count - 1 }, () => pile.top!) : [];
    return <Pile cards={[pile.top, ...under]} label={label} />;
  }

  return (
    <div className={styles.hiddenStack} aria-label={`${label}, ${pile.count} cards`}>
      <span className={styles.stackLabel}>{label}</span>
      <Card variant="back" />
      <span className={styles.stackCount}>{pile.count}</span>
    </div>
  );
}

function PlayerRow({
  row,
  align,
  isViewer,
}: {
  row: BoardSnapshot['topPlayer'];
  align: 'top' | 'bottom';
  isViewer: boolean;
}) {
  const scratch = scratchCards(row.scratchPiles);
  const hand =
    row.hand.kind === 'hidden'
      ? row.hand
      : isViewer
        ? row.hand
        : { kind: 'hidden' as const, count: row.hand.cards.length };

  return (
    <div className={`${styles.playerRow} ${align === 'top' ? styles.rowTop : styles.rowBottom}`}>
      <span className={styles.playerLabel}>P{row.seat}</span>
      <div className={styles.handArea}>
        <span className={styles.handCaption}>hand</span>
        <Hand hand={hand} />
      </div>
      <div className={styles.scratchArea}>
        <span className={styles.handCaption}>scratch</span>
        <Pile cards={scratch} />
      </div>
    </div>
  );
}

export function BoardLayout({
  snapshot,
  showPassScreen = false,
  onPassContinue,
}: BoardLayoutProps) {
  const passPlayer = snapshot.currentPlayerSeat;
  const bottomIsViewer = snapshot.bottomPlayer.seat === snapshot.viewerSeat;

  return (
    <div className={styles.board}>
      <PlayerRow row={snapshot.topPlayer} align="top" isViewer={!bottomIsViewer} />
      <div className={styles.table} aria-label="Table piles">
        <div className={styles.playedPiles}>
          {snapshot.playedPiles.map((pile, index) => (
            <Pile key={`played-${index}`} cards={pile} label={`pile ${index + 1}`} />
          ))}
        </div>
        <div className={styles.deckArea}>
          <TablePile label="deck" pile={snapshot.deck} />
          <TablePile label="disc." pile={snapshot.discard} />
        </div>
      </div>
      <PlayerRow row={snapshot.bottomPlayer} align="bottom" isViewer={bottomIsViewer} />
      <footer className={styles.dialog}>
        <Window variant="dialog">
          <p className={styles.dialogText}>&gt; {snapshot.dialogText}</p>
        </Window>
      </footer>
      {showPassScreen && onPassContinue ? (
        <PassScreen playerNumber={passPlayer} onContinue={onPassContinue} />
      ) : null}
    </div>
  );
}
