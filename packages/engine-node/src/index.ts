export { callEngine, connectEngine, type EngineConnection } from './client.js';
export { playableDiscardTurn } from './game/playableDiscard.js';
export { encodeFrame, createFrameReader } from './frame.js';
export { applyLegalDiscardTurn } from './smoke/applyLegalDiscard.js';
export { smokeWireCases, STD_NUM_PLAYERS, type SmokeWireCase } from './smoke/fixtures.js';
export { runEngineSmoke, type SmokeResult } from './smoke/runSmoke.js';
export {
  countRepeatedSubmessages,
  currentPlayerIndex,
  encodeApplyTurnRequest,
  encodeDiscardTurn,
  encodeErrorResponse,
  encodeNewGameRequest,
  isGameStateResponse,
  parseErrorResponse,
  parseGameStateResponse,
  playableCardPayloads,
  playableDiscardCardPayloads,
} from './wire/protoBytes.js';
export { walkFields, type WireField } from './wire/walk.js';
export { encodeVarint, readVarint } from './wire/varint.js';
export { formatEngineAddr, parseEngineAddr, type EngineAddr } from './parseEngineAddr.js';
export { engineBinExists, resolveEngineBin } from './resolveEngineBin.js';
export { repoRoot } from './repoRoot.js';
export { startEngine, type StartedEngine, type StartEngineOptions } from './startEngine.js';

export type {
  ApplyTurnRequest,
  GameRulesReply,
  GameRulesRequest,
  GameStateReply,
  NewGameRequest,
  Ping,
  PingReply,
  Request,
  Response,
} from './gen/flip_bo/engine/v1/engine_pb.js';
export {
  ApplyTurnRequestSchema,
  GameRulesReplySchema,
  GameRulesRequestSchema,
  GameStateReplySchema,
  NewGameRequestSchema,
  PingSchema,
  PingReplySchema,
  RequestSchema,
  ResponseSchema,
} from './gen/flip_bo/engine/v1/engine_pb.js';
