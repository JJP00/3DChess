export interface MoveRecord {
  san: string;
  from: string;
  to: string;
  color: 'w' | 'b';
  promotion?: string;
}

export interface GameRestoreParams {
  gameId: string;
  whitePlayerName: string;
  blackPlayerName?: string;
  fen: string;
  pgn?: string;
  status: 'waiting' | 'active' | 'finished';
  result?: 'checkmate' | 'stalemate' | 'draw' | 'resignation' | 'timeout';
  winner?: 'white' | 'black' | null;
  createdAt: string;
  finishedAt?: string;
  lastActivityAt: string;
}

export interface GameState {
  gameId: string;
  fen: string;
  turn: 'white' | 'black';
  players: { white: string; black?: string };
  check: boolean;
  checkmate: boolean;
  stalemate: boolean;
  draw: boolean;
  gameOver: boolean;
  moveCount: number;
  pendingDrawOffer: { offeredBy: string; offeredAt: number } | null;
  status: 'waiting' | 'active' | 'finished';
  result?: string;
  winner?: 'white' | 'black' | null;
  date?: string;
  createdAt: string;
  finishedAt?: string;
  lastActivityAt: string;
}

export interface MoveResult {
  san: string;
  from: string;
  to: string;
  color: 'w' | 'b';
  fen: string;
  turn: 'white' | 'black';
  check: boolean;
  checkmate: boolean;
  stalemate: boolean;
  draw: boolean;
  gameOver: boolean;
}
