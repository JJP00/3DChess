import { GameState, MoveResult } from 'src/domain/interfaces/game.interfaces';
import { RoomPlayerDTO } from '../dto/RoomPlayerDTO';
import { MoveDTO } from '../dto/MoveDTO';

export const WS = {
  // server → client
  RoomError: 'room:error',
  RoomReady: 'room:ready',
  RoomWaiting: 'room:waiting',
  RoomPlayerDisconnect: 'room:playerDisconnect',
  RoomMove: 'room:move',
  RoomDrawOffer: 'room:drawOffer',
  // client → server
  JoinRoom: 'client:joinRoom',
  MakeMove: 'client:makeMove',
  DrawOffer: 'client:drawOffer',
} as const;

export type WsEvent = (typeof WS)[keyof typeof WS];

export interface ServerToClientEvents {
  [WS.RoomError]: (payload: { message: string }) => void;
  [WS.RoomReady]: (payload: GameState) => void;
  [WS.RoomWaiting]: (payload: GameState) => void;
  [WS.RoomPlayerDisconnect]: (payload: { playerId: string }) => void;
  [WS.RoomMove]: (payload: MoveResult) => void;
  [WS.RoomDrawOffer]: (payload: { offeredBy: string; offeredAt: number }) => void;
}

export interface ClientToServerEvents {
  [WS.JoinRoom]: (payload: RoomPlayerDTO) => void;
  [WS.MakeMove]: (payload: MoveDTO) => void;
  [WS.DrawOffer]: (payload: RoomPlayerDTO) => void;
}
