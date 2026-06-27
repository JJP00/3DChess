import { GameState, MoveResult } from 'src/domain/interfaces/game.interfaces';
import { RoomPlayerDTO } from '../dto/RoomPlayerDTO';
import { MoveDTO } from '../dto/MoveDTO';
import { DrawResponseDTO } from '../dto/DrawResponseDTO';

export const WS = {
  // server → client
  RoomError: 'room:error',
  RoomReady: 'room:ready',
  RoomWaiting: 'room:waiting',
  RoomPlayerDisconnect: 'room:playerDisconnect',
  RoomMove: 'room:move',
  RoomDrawOffer: 'room:drawOffer',
  RoomDrawResponse: 'room:drawResponse',
  // client → server
  JoinRoom: 'client:joinRoom',
  MakeMove: 'client:makeMove',
  DrawOffer: 'client:drawOffer',
  DrawResponse: 'client:drawResponse',
} as const;

export type WsEvent = (typeof WS)[keyof typeof WS];

export interface ServerToClientEvents {
  [WS.RoomError]: (payload: { message: string }) => void;
  [WS.RoomReady]: (payload: GameState) => void;
  [WS.RoomWaiting]: (payload: GameState) => void;
  [WS.RoomPlayerDisconnect]: (payload: { playerId: string }) => void;
  [WS.RoomMove]: (payload: MoveResult) => void;
  [WS.RoomDrawOffer]: (payload: { roomId: string; offeredBy: string; offeredAt: number }) => void;
  [WS.RoomDrawResponse]: (payload: GameState) => void;
}

export interface ClientToServerEvents {
  [WS.JoinRoom]: (payload: RoomPlayerDTO) => void;
  [WS.MakeMove]: (payload: MoveDTO) => void;
  [WS.DrawOffer]: (payload: RoomPlayerDTO) => void;
  [WS.DrawResponse]: (payload: DrawResponseDTO) => void;
}
