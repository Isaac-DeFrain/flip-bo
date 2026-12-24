import { create } from '@bufbuild/protobuf';

import type { GameState } from '../gen/flip_bo/rules/v1/rules_pb.js';
import { MoveSchema, TurnSchema } from '../gen/flip_bo/rules/v1/rules_pb.js';

/** One-card discard turn using hand cards and deck top (deduped). */
export function playableDiscardTurn(state: GameState) {
  const seat = state.currentPlayer;
  const player = state.players[seat];
  if (!player) {
    throw new Error('current player missing from GameState');
  }

  const cards = [...player.hand, ...(player.playerDeck.length > 0 ? [player.playerDeck[0]!] : [])];
  const seen = new Set<string>();
  for (const card of cards) {
    const key = `${card.sign}:${card.number}`;
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    return create(TurnSchema, {
      moves: [
        create(MoveSchema, {
          kind: { case: 'discard', value: { card } },
        }),
      ],
    });
  }

  throw new Error('no playable card for discard probe');
}
