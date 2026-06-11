import { Move } from "chess.js";
import { Piece } from "../class/Piece.ts";
import { resolveCapture } from "./captureLogic.ts";
import { resolveCastling } from "./castleLogic.ts";

export function computeNextPieces(
  prev: Piece[],
  selectedId: string,
  targetPos: [number, number, number],
  move: Move,
): Piece[] {
  let capturedId: string | null = null;
  let graveyardPos: [number, number, number] | null = null;
  let rookID: string | null = null;
  let rookPos: [number, number, number] | null = null;

  if (move.captured) {
    ({ capturedId, graveyardPos } = resolveCapture(prev, move));
  }
  if (move.isQueensideCastle() || move.isKingsideCastle()) {
    ({ rookID, rookPos } = resolveCastling(move));
  }

  return prev.map((p) => {
    if (p.id === selectedId) {
      return {
        ...p,
        pos: [targetPos[0], p.pos[1], targetPos[2]] as [number, number, number],
      };
    }
    if (p.id === capturedId && graveyardPos) {
      return { ...p, pos: graveyardPos };
    }
    if (rookID && p.id === rookID && rookPos) {
      return { ...p, pos: rookPos };
    }
    return p;
  });
}
