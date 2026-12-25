import { create } from '@bufbuild/protobuf';
import { callEngine, GameRulesRequestSchema, RequestSchema } from '@flip-bo/engine-node';
import { NextResponse } from 'next/server';

import { getEngineSupervisor } from '@/lib/engine';

export async function GET() {
  try {
    const addr = await getEngineSupervisor().addr();
    const response = await callEngine(
      create(RequestSchema, {
        payload: { case: 'gameRules', value: create(GameRulesRequestSchema) },
      }),
      { addr },
    );

    if (response.payload.case !== 'gameRules' || !response.payload.value.rules) {
      return NextResponse.json(
        { ok: false, error: 'unexpected_response', case: response.payload.case },
        { status: 502 },
      );
    }

    const rules = response.payload.value.rules;
    return NextResponse.json({
      ok: true,
      rules: {
        maxCardNumber: rules.maxCardNumber,
        maxPiles: rules.maxPiles,
        maxHandSize: rules.maxHandSize,
        numPlayers: rules.numPlayers,
        maxPlayerDeckSize: rules.maxPlayerDeckSize,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'engine_unreachable';
    return NextResponse.json({ ok: false, error: message }, { status: 503 });
  }
}
