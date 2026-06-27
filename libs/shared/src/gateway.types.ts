import { GameState, MoveResult } from './game.types';

export const WS = {
  // server → client
  RoomError: 'room:error',
  RoomReady: 'room:ready',
  RoomWaiting: 'room:waiting',
  RoomPlayerDisconnect: 'room:playerDisconnect',
  RoomMove: 'room:move',
  RoomDrawOffer: 'room:drawOffer',
  RoomDrawResponse: 'room:drawResponse',
  RoomResignGame: 'room:resign',
  RoomGameStateResponse: 'room:gameStateResponse',

  // client → server
  JoinRoom: 'client:joinRoom',
  MakeMove: 'client:makeMove',
  DrawOffer: 'client:drawOffer',
  DrawResponse: 'client:drawResponse',
  PlayerResign: 'client:resignGame',
  GetGameState: 'client:getGameState',
} as const;

export type WsEvent = (typeof WS)[keyof typeof WS];

export interface JoinRoomPayload {
  roomId: string;
  playerId: string;
}

export interface MakeMovePayload {
  roomId: string;
  playerId: string;
  from: string;
  to: string;
  promotion?: string;
}

export interface DrawResponsePayload {
  roomId: string;
  playerId: string;
  accept: boolean;
}

export interface RoomIdPayload {
  roomId: string;
}

export interface ServerToClientEvents {
  [WS.RoomError]: (payload: { message: string }) => void;
  [WS.RoomReady]: (payload: GameState) => void;
  [WS.RoomWaiting]: (payload: GameState) => void;
  [WS.RoomPlayerDisconnect]: (payload: { playerId: string }) => void;
  [WS.RoomMove]: (payload: MoveResult) => void;
  [WS.RoomDrawOffer]: (payload: { roomId: string; offeredBy: string; offeredAt: number }) => void;
  [WS.RoomDrawResponse]: (payload: GameState) => void;
  [WS.RoomResignGame]: (payload: GameState) => void;
  [WS.RoomGameStateResponse]: (payload: GameState) => void;
}

export interface ClientToServerEvents {
  [WS.JoinRoom]: (payload: JoinRoomPayload) => void;
  [WS.MakeMove]: (payload: MakeMovePayload) => void;
  [WS.DrawOffer]: (payload: JoinRoomPayload) => void;
  [WS.DrawResponse]: (payload: DrawResponsePayload) => void;
  [WS.PlayerResign]: (payload: JoinRoomPayload) => void;
  [WS.GetGameState]: (payload: RoomIdPayload) => void;
}
