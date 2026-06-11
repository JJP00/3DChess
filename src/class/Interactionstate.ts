import { Square } from "chess.js";

export interface InteractionState {
  selectedId: string | null;
  highlightedSquares: Square[];
  promoting: boolean;
}
