import { Piece } from "../class/Piece.ts";
import { squareToCardinal } from "./fenTranslation.ts";

export interface CaptureResult {
  capturedId: string | null;
  graveyardPos: [number, number, number] | null;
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
    return { capturedId: null, graveyardPos: null };
  }

  const capturedSquare = move.isEnPassant()
    ? move.to[0] + move.from[1]
    : move.to;

  const [cx, cz] = squareToCardinal(capturedSquare);

  const victim = prev.find((p) => p.pos[0] === cx && p.pos[2] === cz);

  if (!victim) {
    return { capturedId: null, graveyardPos: null };
  }

  const sideX = move.color === "w" ? -6 : 6;
  const alreadyDead = prev.filter(
    (p) => Math.abs(p.pos[0] - sideX) < 0.5,
  ).length;

  const graveyardPos: [number, number, number] = [
    sideX,
    victim.pos[1],
    -3.5 + alreadyDead * 0.8,
  ];

  return { capturedId: victim.id, graveyardPos };
}
