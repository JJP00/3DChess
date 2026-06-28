import {
  ClientToServerEvents,
  JoinRoomPayload,
  MakeMovePayload,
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
