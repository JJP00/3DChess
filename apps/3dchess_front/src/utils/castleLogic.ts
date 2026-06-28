import { Move } from 'chess.js';

export interface CastleResult {
  rookID: string | null;
  rookPos: [number, number, number];
}

export function resolveCastling(move: Move): CastleResult {
  let rookID = '';
  let rookPos: [number, number, number] = [0, 0, 0];
  if (move.isKingsideCastle() && move.color === 'w') {
    rookID = 'wRook2';
    rookPos = [-1.5, 0.03, -3.5];
  }
  if (move.isQueensideCastle() && move.color === 'w') {
    rookID = 'wRook1';
    rookPos = [0.5, 0.03, -3.5];
  }
  if (move.isKingsideCastle() && move.color === 'b') {
    rookID = 'bRook2';
    rookPos = [-1.5, 0.03, 3.5];
  }
  if (move.isQueensideCastle() && move.color === 'b') {
    rookID = 'bRook1';
    rookPos = [0.5, 0.03, 3.5];
  }
  return { rookID: rookID, rookPos: rookPos };
}
