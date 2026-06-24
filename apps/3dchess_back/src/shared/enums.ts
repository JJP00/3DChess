export enum GameStatus {
  Waiting = 'waiting',
  Active = 'active',
  Finished = 'finished',
}

export enum GameResult {
  Checkmate = 'checkmate',
  Stalemate = 'stalemate',
  Draw = 'draw',
  Resignation = 'resignation',
  Timeout = 'timeout',
}

export enum PlayerColor {
  White = 'w',
  Black = 'b',
}
