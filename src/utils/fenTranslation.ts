// export function boardToMAP(pieces: Piece[]): Map<string, string> {
//   const map = new Map<string, string>();
//   for (const piece of pieces) {
//     const key = `${piece.pos[0]},${piece.pos[2]}`;
//     map.set(key, piece.fen);
//   }
//   return map;
// }

// export function boardToFEN(
//   piecesMap: Map<string, string>,
//   turn: boolean,
// ): string {
//   let FENret = "";

//   for (let z: number = 3.5; z >= -3.5; z--) {
//     let emptySpaces = 0;
//     for (let x: number = -3.5; x <= 3.5; x++) {
//       const position = `${x},${z}`;
//       const piece = piecesMap.get(position);
//       if (piece) {
//         if (emptySpaces) FENret += emptySpaces.toString();
//         FENret += piece;
//         emptySpaces = 0;
//       } else {
//         emptySpaces++;
//       }
//     }
//     if (emptySpaces) FENret += emptySpaces.toString();
//     FENret += "/";
//   }

//   if (turn) {
//     FENret += " w";
//   } else FENret += " b";

//   return FENret;
// }

import { Square } from "chess.js";

export function cardinalToSquare(x: number, z: number): Square {
  const number = z + 4.5;
  const letter = String.fromCharCode(-x + (4.5 + 96));

  return `${letter}${number}` as Square;
}

export function squareToCardinal(square: string): [number, number] {
  const file = square.charCodeAt(0); // 'a' = 97
  const rank = parseInt(square[1]);
  const x = 100.5 - file; // inverse of your cardinalToBoard formula
  const z = rank - 4.5;
  return [x, z];
}
