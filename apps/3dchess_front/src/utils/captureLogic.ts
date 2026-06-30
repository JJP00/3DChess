import { Piece } from '../types/Piece.ts';
import { squareToCardinal } from './fenTranslation.ts';

export interface CaptureResult {
  capturedId: string | null;
}

export function resolveCapture(
  prev: Piece[],
  move: {
    isEnPassant: () => boolean;
    to: string;
    from: string;
    color: string;
    captured?: string;
  },
): CaptureResult {
  if (!move.captured) {
    return { capturedId: null };
  }

  const capturedSquare = move.isEnPassant() ? move.to[0] + move.from[1] : move.to;

  const [cx, cz] = squareToCardinal(capturedSquare);

  const victim = prev.find((p) => p.pos[0] === cx && p.pos[2] === cz);

  if (!victim) {
    return { capturedId: null };
  }

  return { capturedId: victim.id };
}
