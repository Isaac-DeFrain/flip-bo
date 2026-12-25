import { create } from '@bufbuild/protobuf';
import type { Card, Move } from '@flip-bo/engine-node/rules_pb';
import { CardSchema, CardSign, MoveSchema } from '@flip-bo/engine-node/rules_pb';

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
      scratchIndex: Number(move.kind.value.scratchPile),
      card: protoCardToUi(move.kind.value.card),
    };
  }

  if (move.kind.case === 'playCard' && move.kind.value.card) {
    return {
      kind: 'playCard',
      pileIndex: Number(move.kind.value.pile),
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
