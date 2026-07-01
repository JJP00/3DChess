import { Move } from 'chess.js';
import { Piece } from '../types/Piece.ts';
import { resolveCapture } from './captureLogic.ts';
import { resolveCastling } from './castleLogic.ts';

export interface MoveExecutionResult {
  pieces: Piece[];
  capturedPiece: Piece | null;
}

export function computeNextPieces(
  prev: Piece[],
  selectedId: string,
  targetPos: [number, number, number],
  move: Move,
): MoveExecutionResult {
  let capturedId: string | null = null;
  let rookID: string | null = null;
  let rookPos: [number, number, number] | null = null;

  if (move.captured) {
    ({ capturedId } = resolveCapture(prev, move));
  }
  if (move.isQueensideCastle() || move.isKingsideCastle()) {
    ({ rookID, rookPos } = resolveCastling(move));
  }

  const capturedPiece = capturedId ? (prev.find((p) => p.id === capturedId) ?? null) : null;

  const pieces = prev
    .filter((p) => p.id !== capturedId)
    .map((p) => {
      if (p.id === selectedId) {
        return {
          ...p,
          pos: [targetPos[0], p.pos[1], targetPos[2]] as [number, number, number],
        };
      }
      if (rookID && p.id === rookID && rookPos) {
        return { ...p, pos: rookPos };
      }
      return p;
    });

  return { pieces, capturedPiece };
}
