import * as THREE from 'three';
import { Piece } from '../types/Piece.ts';
import { squareToCardinal } from './fenTranslation.ts';

const PIECE_TYPE_MAP: Record<string, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

const PROMO_NAME: Record<string, string> = {
  q: 'Queen',
  r: 'Rook',
  b: 'Bishop',
  n: 'Knight',
};

export function fenToPieces(
  fen: string,
  nodes: Record<string, THREE.Mesh>,
  materials: Record<string, THREE.Material>,
): Piece[] {
  const placement = fen.split(' ')[0];
  const ranks = placement.split('/'); // ranks[0] = rank 8 ... ranks[7] = rank 1

  const counters: Record<string, number> = {
    wPawn: 0,
    wKnight: 0,
    wBishop: 0,
    wRookExtra: 0,
    wQueen: 0,
    bPawn: 0,
    bKnight: 0,
    bBishop: 0,
    bRookExtra: 0,
    bQueen: 0,
  };

  const pieces: Piece[] = [];

  for (let i = 0; i < 8; i++) {
    const rank = 8 - i;
    let fileIdx = 0;
    for (const ch of ranks[i] ?? '') {
      if (/\d/.test(ch)) {
        fileIdx += parseInt(ch, 10);
        continue;
      }
      const color = ch === ch.toUpperCase() ? 'w' : 'b';
      const type = PIECE_TYPE_MAP[ch.toLowerCase()];
      if (!type) continue;

      const file = String.fromCharCode(97 + fileIdx);
      const square = `${file}${rank}`;
      const [x, z] = squareToCardinal(square);

      const geometry = nodes[type]?.geometry;
      if (!geometry) {
        fileIdx++;
        continue;
      }
      const material = color === 'w' ? materials.Lights : materials.Darks;
      const needsFlip = color === 'b' && (type === 'Bishop' || type === 'Knight');
      const rotation: [number, number, number] | undefined = needsFlip
        ? [-Math.PI, 0, -Math.PI]
        : undefined;

      let id: string;
      if (type === 'King') {
        id = `${color}King`;
      } else if (type === 'Queen') {
        const n = counters[`${color}Queen`]++;
        id = n === 0 ? `${color}Queen` : `${color}Queen${n + 1}`;
      } else if (type === 'Rook') {
        const homeId =
          color === 'w' && square === 'a1'
            ? 'wRook1'
            : color === 'w' && square === 'h1'
              ? 'wRook2'
              : color === 'b' && square === 'a8'
                ? 'bRook1'
                : color === 'b' && square === 'h8'
                  ? 'bRook2'
                  : null;
        id = homeId ?? `${color}Rook${counters[`${color}RookExtra`]++ + 3}`;
      } else if (type === 'Pawn') {
        id = `${color}Pawn${counters[`${color}Pawn`]++}`;
      } else {
        id = `${color}${type}${counters[`${color}${type}`]++ + 1}`;
      }

      pieces.push({
        id,
        geometry,
        material,
        pos: [x, 0.03, z],
        color,
        rotation,
      });
      fileIdx++;
    }
  }

  return pieces;
}

export { PROMO_NAME };
