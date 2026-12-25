import { create } from '@bufbuild/protobuf';
import type { Card, Move } from '@flip-bo/engine-node';
import { CardSchema, CardSign, MoveSchema } from '@flip-bo/engine-node';

import { cardsEqual } from './cardEqual';
import type { UiCard, UiMove } from './uiTypes';

function protoCardToUi(card: Card): UiCard {
  return {
    sign: card.sign === CardSign.NEG ? 'neg' : 'pos',
    number: card.number,
  };
}

export function uiMoveFromProto(move: Move): UiMove | null {
  if (move.kind.case === 'discard' && move.kind.value.card) {
    return {
      kind: 'discard',
      scratchIndex: move.kind.value.scratchPile,
      card: protoCardToUi(move.kind.value.card),
    };
  }

  if (move.kind.case === 'playCard' && move.kind.value.card) {
    return {
      kind: 'playCard',
      pileIndex: move.kind.value.pile,
      card: protoCardToUi(move.kind.value.card),
    };
  }

  return null;
}

export function uiMoveToProto(move: UiMove): Move {
  const card = create(CardSchema, {
    sign: move.card.sign === 'neg' ? CardSign.NEG : CardSign.POS,
    number: move.card.number,
  });

  if (move.kind === 'discard') {
    return create(MoveSchema, {
      kind: {
        case: 'discard',
        value: { card, scratchPile: move.scratchIndex },
      },
    });
  }

  return create(MoveSchema, {
    kind: {
      case: 'playCard',
      value: { pile: move.pileIndex, card },
    },
  });
}

export function pickLegalMove(legalMoves: UiMove[], candidate: UiMove): UiMove | null {
  return (
    legalMoves.find((m) => {
      if (m.kind !== candidate.kind) {
        return false;
      }

      if (!cardsEqual(m.card, candidate.card)) {
        return false;
      }

      if (m.kind === 'discard' && candidate.kind === 'discard') {
        return m.scratchIndex === candidate.scratchIndex;
      }

      if (m.kind === 'playCard' && candidate.kind === 'playCard') {
        return m.pileIndex === candidate.pileIndex;
      }

      return false;
    }) ?? null
  );
}
