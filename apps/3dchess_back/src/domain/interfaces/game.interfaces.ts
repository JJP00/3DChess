import { GameStatus, GameResult, PlayerColor } from 'src/shared/enums';

export interface MoveRecord {
  san: string;
  from: string;
  to: string;
  color: PlayerColor;
  promotion?: string;
}

export interface GameRestoreParams {
  gameId: string;
  whitePlayerName: string;
  whitePlayerId: string;
  blackPlayerName?: string;
  blackPlayerId?: string;
  fen: string;
  pgn?: string;
  status: GameStatus;
  result?: GameResult;
  winner?: PlayerColor | null;
  createdAt: string;
  finishedAt?: string;
  lastActivityAt: string;
}

export interface GameState {
  gameId: string;
  fen: string;
  turn: PlayerColor;
  players: { white: string; black?: string };
  playersId: { white: string; black?: string };
  check: boolean;
  checkmate: boolean;
  stalemate: boolean;
  draw: boolean;
  gameOver: boolean;
  moveCount: number;
  pendingDrawOffer: { offeredBy: string; offeredAt: number } | null;
  status: GameStatus;
  result?: string;
  winner?: PlayerColor | null;
  date?: string;
  createdAt: string;
  finishedAt?: string;
  lastActivityAt: string;
}

export interface MoveResult {
  san: string;
  from: string;
  to: string;
  color: PlayerColor;
  fen: string;
  turn: PlayerColor;
  check: boolean;
  checkmate: boolean;
  stalemate: boolean;
  draw: boolean;
  gameOver: boolean;
}

export interface PaginatedGames {
  items: GameState[];
  total: number;
  limit: number;
  offset: number;
}
