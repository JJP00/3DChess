import { GameStatus, GameState, MoveRecord } from '@3dchess/shared';

export interface PlayerName {
  playerName: string;
}

export interface PlayerId {
  playerId: string;
}

export interface RoomPlayer {
  roomId: string;
  playerId: string;
}

export interface MoveHistory {
  moves: MoveRecord[];
  pgn: string;
}

export interface GameListReq {
  status?: GameStatus;
  limit?: number;
  offset?: number;
}

export interface GameList {
  items: GameState[];
  total: number;
  limit: number;
  offset: number;
}
