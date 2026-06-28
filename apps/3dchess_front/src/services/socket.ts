import {
  ClientToServerEvents,
  DrawResponsePayload,
  JoinRoomPayload,
  MakeMovePayload,
  RoomIdPayload,
  ServerToClientEvents,
  WS,
} from '@3dchess/shared';
import { io, Socket } from 'socket.io-client';

const API_URL = import.meta.env.VITE_BACK_URL;
const API_PORT = import.meta.env.VITE_BACK_PORT;

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export const connectToGame = (joinRoomPayload: JoinRoomPayload): GameSocket => {
  const socket: GameSocket = io(`${API_URL}:${API_PORT}/games`, {
    reconnection: true,
  });

  socket.on('connect', () => {
    socket.emit(WS.JoinRoom, joinRoomPayload);
  });

  return socket;
};

export const disconnectFromGame = (socket: GameSocket) => {
  socket.disconnect();
};

// ── Type-safe emit helpers ──

export const sendMove = (socket: GameSocket, payload: MakeMovePayload) => {
  socket.emit(WS.MakeMove, payload);
};

export const sendDrawOffer = (socket: GameSocket, payload: JoinRoomPayload) => {
  socket.emit(WS.DrawOffer, payload);
};

export const sendDrawResponse = (socket: GameSocket, payload: DrawResponsePayload) => {
  socket.emit(WS.DrawResponse, payload);
};

export const sendResign = (socket: GameSocket, payload: JoinRoomPayload) => {
  socket.emit(WS.PlayerResign, payload);
};

export const sendGetGameState = (socket: GameSocket, payload: RoomIdPayload) => {
  socket.emit(WS.GetGameState, payload);
};
