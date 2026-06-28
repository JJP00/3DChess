import React, { useRef, useState, useEffect, useReducer, useMemo, ElementRef } from 'react';
import { OrbitControls, Outlines, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import AnimatedPiece from './AnimatedPiece.tsx';
import { cardinalToSquare } from '../utils/fenTranslation.ts';
import { Chess, Square } from 'chess.js';
import { getInitialPieces } from '../data/initialPieces.ts';
import SquareHighlight from './SquareHighlight.tsx';
import { computeNextPieces } from '../utils/moveExecution.ts';
import PawnPromotion from './PawnPromotion.tsx';
import { getPromotionPieceData } from '../data/promotionPieces.ts';
import TurnIndicator from './TurnIndicator.tsx';
import { GameState } from '../types/Gamestate.ts';
import { InteractionState } from '../types/Interactionstate.ts';
import { Piece } from '../types/Piece.ts';
import CameraSnap from './CameraSnap.tsx';
import { useControls } from 'leva';

type InteractionAction =
  | { type: 'select'; id: string; squares: Square[] }
  | { type: 'deselect' }
  | { type: 'promote' };

function interactionReducer(state: InteractionState, action: InteractionAction): InteractionState {
  switch (action.type) {
    case 'select':
      return {
        selectedId: action.id,
        highlightedSquares: action.squares,
        promoting: false,
      };
    case 'deselect':
      return {
        selectedId: null,
        highlightedSquares: [],
        promoting: false,
      };
    case 'promote':
      return {
        selectedId: null,
        highlightedSquares: [],
        promoting: true,
      };
    default:
      return state;
  }
}

const initialInteraction: InteractionState = {
  selectedId: null,
  highlightedSquares: [],
  promoting: false,
};

/* ── Component ───────────────────────────────────────────────────── */

export default function Chessboard({
  onTurnChange,
  onGameStateChange,
  ...props
}: {
  onTurnChange?: (turn: 'w' | 'b') => void;
  onGameStateChange?: (state: GameState) => void;
} & React.JSX.IntrinsicElements['group']) {
  const { nodes, materials } = useGLTF('./models/Chess4-Draco.glb') as unknown as {
    nodes: Record<string, THREE.Mesh>;
    materials: Record<string, THREE.Material>;
  };
  //draco cdns
  //"https://www.gstatic.com/draco/versioned/decoders/1.5.5/"
  const [pieces, setPieces] = useState<Piece[]>(() => getInitialPieces(nodes, materials));

  const [interaction, dispatch] = useReducer(interactionReducer, initialInteraction);
  const { selectedId, highlightedSquares, promoting } = interaction;

  const chessGame = useRef<Chess>(null!);
  if (chessGame.current === null) chessGame.current = new Chess();

  const [turn, setTurn] = useState<'w' | 'b'>(() => chessGame.current.turn());
  const pendingPromotion = useRef<{
    from: Square;
    to: Square;
    targetPos: [number, number, number];
    pieceId: string;
  } | null>(null);

  // Stabilize callbacks so the mount-only effect always calls the latest
  const onTurnChangeRef = useRef(onTurnChange);
  onTurnChangeRef.current = onTurnChange;

  const onGameStateChangeRef = useRef(onGameStateChange);
  onGameStateChangeRef.current = onGameStateChange;

  const controlsRef = useRef<ElementRef<typeof OrbitControls>>(null);

  const { snapEnabled } = useControls({
    snapEnabled: false,
  });

  const emitGameState = () => {
    const g = chessGame.current;
    const state: GameState = {
      isCheckmate: g.isCheckmate(),
      isStalemate: g.isStalemate(),
      isDraw: g.isDraw(),
      isGameOver: g.isGameOver(),
      isCheck: g.inCheck(),
    };
    onGameStateChangeRef.current?.(state);
    return state;
  };

  useEffect(() => {
    onTurnChangeRef.current?.(chessGame.current.turn());
    emitGameState();
  }, []);

  const checkSquare = useMemo<Square[]>(() => {
    if (!chessGame.current.inCheck()) return [];
    const kingId = turn === 'w' ? 'wKing' : 'bKing';
    const king = pieces.find((p) => p.id === kingId);
    if (!king) return [];
    return [cardinalToSquare(king.pos[0], king.pos[2])];
  }, [turn, pieces]);

  const getPiece = (id: string) => pieces.find((p) => p.id === id);

  const selectPiece = (id: string, square: Square) => {
    const moves = chessGame.current.moves({ square, verbose: true });
    dispatch({ type: 'select', id, squares: moves.map((m) => m.to) });
  };

  const clearSelection = () => {
    dispatch({ type: 'deselect' });
  };

  const handleSquareClick = (
    clickedPieceId: string | null,
    targetPos: [number, number, number],
  ) => {
    if (promoting) return;

    const targetSquare = cardinalToSquare(targetPos[0], targetPos[2]);

    // 1. No piece selected — try to select one
    if (!selectedId) {
      if (!clickedPieceId) return;
      const piece = getPiece(clickedPieceId);
      if (!piece || piece.color !== chessGame.current.turn()) return;
      selectPiece(clickedPieceId, targetSquare);
      return;
    }

    // 2. Clicked another own piece — switch selection
    if (clickedPieceId && clickedPieceId !== selectedId) {
      const clickedPiece = getPiece(clickedPieceId);
      const selectedPiece = getPiece(selectedId);
      if (clickedPiece && selectedPiece && clickedPiece.color === selectedPiece.color) {
        selectPiece(clickedPieceId, targetSquare);
        return;
      }
    }

    // 3. Attempt move (empty square or capture)
    const selectedPiece = getPiece(selectedId)!;
    const from = cardinalToSquare(selectedPiece.pos[0], selectedPiece.pos[2]);
    const to = targetSquare;

    // 4. Validate move is legal before proceeding
    const availableMoves = chessGame.current.moves({
      square: from,
      verbose: true,
    });
    const targetMove = availableMoves.find((m) => m.to === to);
    if (!targetMove) {
      clearSelection();
      return;
    }

    // 5. Check if promoting
    if (selectedId.includes('Pawn') && targetMove.promotion) {
      pendingPromotion.current = { from, to, targetPos, pieceId: selectedId };
      dispatch({ type: 'promote' });
      return;
    }

    // 6. Execute normal move
    try {
      const move = chessGame.current.move({ from, to });
      if (move) {
        setPieces((prev) => computeNextPieces(prev, selectedId, targetPos, move));
        clearSelection();
        const nextTurn = chessGame.current.turn();
        setTurn(nextTurn);
        onTurnChange?.(nextTurn);
        emitGameState();
      }
    } catch {
      console.error('Illegal move:', `from: ${from} to: ${to}`, `piece: ${selectedId}`);
      clearSelection();
    }
  };

  const handlePromotionClick = (promotionId: string) => {
    if (!pendingPromotion.current) return;

    const { from, to, targetPos, pieceId } = pendingPromotion.current;

    const promotionMap: Record<string, string> = {
      Queen: 'q',
      Rook: 'r',
      Bishop: 'b',
      Knight: 'n',
    };
    const promotion = promotionMap[promotionId];
    if (!promotion) return;

    const promotingColor = chessGame.current.turn();

    try {
      const move = chessGame.current.move({
        from,
        to,
        promotion,
      });

      if (move) {
        const promoData = getPromotionPieceData(nodes, materials, promotingColor, promotionId);

        setPieces((prev) => {
          let updated = computeNextPieces(prev, pieceId, targetPos, move);
          if (promoData) {
            updated = updated.map((p) =>
              p.id === pieceId
                ? {
                    ...p,
                    geometry: promoData.geometry,
                    material: promoData.material,
                    rotation: promoData.rotation ?? p.rotation,
                  }
                : p,
            );
          }
          return updated;
        });
        const nextTurn = chessGame.current.turn();
        setTurn(nextTurn);
        onTurnChange?.(nextTurn);
        emitGameState();
      }
    } catch {
      console.error('Promotion failed');
    }

    pendingPromotion.current = null;
    dispatch({ type: 'deselect' });
  };

  return (
    <>
      <group {...props} dispose={null}>
        <OrbitControls makeDefault ref={controlsRef} enabled={false} />

        <directionalLight
          castShadow
          position={[-3, 3, 1]}
          intensity={4.5}
          shadow-mapSize={[1024, 1024]}
          shadow-camera-near={0.1}
          shadow-camera-far={20}
          shadow-camera-top={5}
          shadow-camera-right={5}
          shadow-camera-bottom={-5}
          shadow-camera-left={-5}
          shadow-normalBias={0.03}
        />

        <ambientLight intensity={1.5} />

        <CameraSnap controlsRef={controlsRef} enabled={snapEnabled} />

        {/* Board squares */}
        <mesh // white squares
          receiveShadow
          geometry={nodes.Board_0.geometry}
          material={materials.Lights}
          position={[3.5, 0, -3.5]}
        ></mesh>
        <mesh // black squares
          receiveShadow
          geometry={nodes.Board_1.geometry}
          material={materials.Darks}
          position={[3.5, 0, -3.5]}
        >
          <Outlines screenspace thickness={0.08} color={'#383838'} />
        </mesh>

        {/* Invisible interaction plane */}
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.01, 0]}
          onClick={(e) => {
            e.stopPropagation();
            const targetX = Math.floor(e.point.x) + 0.5;
            const targetZ = Math.floor(e.point.z) + 0.5;
            handleSquareClick(null, [targetX, 0, targetZ]);
          }}
        >
          <planeGeometry args={[8, 8]} />
          <meshBasicMaterial visible={false} />
        </mesh>

        {/* Move highlights */}
        <SquareHighlight squares={highlightedSquares} color="#fcf48c" />
        {/* Check highlights */}
        <SquareHighlight squares={checkSquare} color="#ffa29c" />

        {/* Pieces */}
        {pieces.map((piece) => (
          <AnimatedPiece
            key={piece.id}
            geometry={piece.geometry}
            material={piece.material}
            position={piece.pos}
            rotation={piece.rotation}
            isSelected={selectedId === piece.id}
            onClick={() => handleSquareClick(piece.id, piece.pos)}
          ></AnimatedPiece>
        ))}

        <PawnPromotion
          color={chessGame.current.turn()} // segun que lazo promociona
          pieceScale={1} // cambiar segun tamaño del plano
          piecePosition={[0, -0.75, -0.5]}
          position={[0, 5, 0]} // encima del peon o simplemente en el centro elevado
          planeSize={[5, 2]}
          borderWidth={0.25}
          visible={promoting} // esconder si no esta promocionando
          onPieceSelect={handlePromotionClick}
        />

        <TurnIndicator turn={turn} />
      </group>
    </>
  );
}

useGLTF.preload('./models/Chess4-Draco.glb');
