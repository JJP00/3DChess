import React, {
  useRef,
  useState,
  useEffect,
  useReducer,
  useMemo,
  useCallback,
  ElementRef,
} from 'react';
import { OrbitControls, Outlines, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import AnimatedPiece from './AnimatedPiece.tsx';
import { cardinalToSquare, squareToCardinal } from '../utils/fenTranslation.ts';
import { Chess, Move, Square } from 'chess.js';
import {
  GameStatus,
  PlayerColor,
  MoveResult,
  WS,
  type GameState as SharedGameState,
} from '@3dchess/shared';
import { getInitialPieces } from '../data/initialPieces.ts';
import SquareHighlight from './SquareHighlight.tsx';
import { computeNextPieces } from '../utils/moveExecution.ts';
import { fenToPieces, PROMO_NAME } from '../utils/fenToPieces.ts';
import PawnPromotion from './PawnPromotion.tsx';
import { getPromotionPieceData } from '../data/promotionPieces.ts';
import TurnIndicator from './TurnIndicator.tsx';
import { GameState } from '../types/Gamestate.ts';
import { InteractionState } from '../types/Interactionstate.ts';
import { Piece } from '../types/Piece.ts';
import CameraSnap from './CameraSnap.tsx';
import GameCameraIntro from './GameCameraIntro.tsx';
import { GameSocket, sendMove, sendGetGameState } from '../services/socket.ts';
import { requestBestMove, type AiLevel } from '../services/stockfishEngine.ts';
import { useGameContext } from '../context/GameContext.tsx';
import { useCapturedPieces } from '../context/CapturedPiecesContext.tsx';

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

export interface MultiplayerConfig {
  socket: GameSocket;
  playerColor: PlayerColor;
  roomId: string;
  playerId: string;
}

export interface AiConfig {
  level: AiLevel;
  playerColor: 'w' | 'b';
}

type ChessboardProps = {
  onTurnChange?: (turn: 'w' | 'b') => void;
  onGameStateChange?: (state: GameState) => void;
  multiplayer?: MultiplayerConfig;
  ai?: AiConfig;
  snapEnabled?: boolean;
  controlsRef?: React.RefObject<ElementRef<typeof OrbitControls> | null>;
} & React.JSX.IntrinsicElements['group'];

function useChessboard({
  onTurnChange,
  onGameStateChange,
  multiplayer,
  ai,
  controlsRef: controlsRefProp,
}: ChessboardProps) {
  const { setSession } = useGameContext();
  const { addCapturedPiece } = useCapturedPieces();
  const { nodes, materials } = useGLTF('./models/Chess4-Draco.glb') as unknown as {
    nodes: Record<string, THREE.Mesh>;
    materials: Record<string, THREE.Material>;
  };
  const { nodes: tableNodes } = useGLTF('./models/Table1-Draco.glb') as unknown as {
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
  const [capturingPieces, setCapturingPieces] = useState<Piece[]>([]);
  const captureByRef = useRef<Record<string, 'w' | 'b'>>({});

  // Keep the latest values without mutating refs during render
  const piecesRef = useRef(pieces);
  useEffect(() => {
    piecesRef.current = pieces;
  }, [pieces]);

  const onTurnChangeRef = useRef(onTurnChange);
  useEffect(() => {
    onTurnChangeRef.current = onTurnChange;
  }, [onTurnChange]);

  const onGameStateChangeRef = useRef(onGameStateChange);
  useEffect(() => {
    onGameStateChangeRef.current = onGameStateChange;
  }, [onGameStateChange]);

  const pendingPromotion = useRef<{
    from: Square;
    to: Square;
    targetPos: [number, number, number];
    pieceId: string;
  } | null>(null);

  const ownControlsRef = useRef<ElementRef<typeof OrbitControls>>(null);
  const controlsRef = controlsRefProp ?? ownControlsRef;

  const awaitingServer = useRef(false);
  const aiMovePending = useRef(false);
  const [aiRetry, setAiRetry] = useState(0);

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

  // ── Camera fly-in animation on game start ──
  // (GameCameraIntro component handles the GSAP animation + OrbitControls handoff)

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

  const isAiTurn = !!ai && turn !== ai.playerColor;
  const isMyTurn =
    !multiplayer || (turn === (multiplayer.playerColor as string) && !awaitingServer.current);

  const handleSquareClick = (
    clickedPieceId: string | null,
    targetPos: [number, number, number],
  ) => {
    if (promoting) return;
    if ((multiplayer && !isMyTurn) || isAiTurn) return;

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

    // 6. Execute move — online: defer to server; local: apply now
    if (multiplayer) {
      sendMove(multiplayer.socket, {
        roomId: multiplayer.roomId,
        playerId: multiplayer.playerId,
        from,
        to,
      });
      awaitingServer.current = true;
      clearSelection();
      return;
    }

    try {
      const move = chessGame.current.move({ from, to });
      if (move) {
        const result = computeNextPieces(piecesRef.current, selectedId, targetPos, move);
        if (result.capturedPiece) {
          const captured = result.capturedPiece;
          captureByRef.current[captured.id] = turn;
          setCapturingPieces((prev) => [...prev, captured]);
        }
        setPieces(result.pieces);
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

    if (multiplayer) {
      sendMove(multiplayer.socket, {
        roomId: multiplayer.roomId,
        playerId: multiplayer.playerId,
        from,
        to,
        promotion,
      });
      awaitingServer.current = true;
      pendingPromotion.current = null;
      dispatch({ type: 'deselect' });
      return;
    }

    try {
      const move = chessGame.current.move({
        from,
        to,
        promotion,
      });

      if (move) {
        const promoData = getPromotionPieceData(nodes, materials, promotingColor, promotionId);

        const result = computeNextPieces(piecesRef.current, pieceId, targetPos, move);
        if (result.capturedPiece) {
          const captured = result.capturedPiece;
          captureByRef.current[captured.id] = turn;
          setCapturingPieces((prev) => [...prev, captured]);
        }

        let updated = result.pieces;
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
        setPieces(updated);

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

  // ── Shared move application (remote players + engine) ──
  const applyExternalMove = useCallback(
    (san: string): boolean => {
      let move: Move | null = null;
      try {
        move = chessGame.current.move(san);
      } catch {
        move = null;
      }
      if (!move) return false;

      const [fx, fz] = squareToCardinal(move.from);
      const [tx, tz] = squareToCardinal(move.to);
      const targetPos: [number, number, number] = [tx, 0.03, tz];

      const currentPieces = piecesRef.current;
      const movingPiece = currentPieces.find(
        (p) => Math.abs(p.pos[0] - fx) < 0.1 && Math.abs(p.pos[2] - fz) < 0.1,
      );
      if (!movingPiece) return false;

      const result = computeNextPieces(currentPieces, movingPiece.id, targetPos, move);
      if (result.capturedPiece) {
        const captured = result.capturedPiece;
        captureByRef.current[captured.id] = move.color;
        setCapturingPieces((prev) => [...prev, captured]);
      }

      let updated = result.pieces;
      if (move.promotion) {
        const promoName = PROMO_NAME[move.promotion];
        if (promoName) {
          const promoData = getPromotionPieceData(nodes, materials, move.color, promoName);
          if (promoData) {
            updated = updated.map((p) =>
              p.id === movingPiece.id
                ? {
                    ...p,
                    geometry: promoData.geometry,
                    material: promoData.material,
                    rotation: promoData.rotation ?? p.rotation,
                  }
                : p,
            );
          }
        }
      }
      setPieces(updated);

      const nextTurn = chessGame.current.turn();
      setTurn(nextTurn);
      onTurnChangeRef.current?.(nextTurn);
      emitGameState();
      return true;
    },
    [nodes, materials],
  );

  // ── Vs. machine: engine move requests ──
  // ai.playerColor is the HUMAN's color; the engine plays the opposite side.
  const aiColor: 'w' | 'b' = ai?.playerColor === 'w' ? 'b' : 'w';

  useEffect(() => {
    if (!ai) return;
    if (aiMovePending.current) return;
    if (turn !== aiColor || chessGame.current.isGameOver()) return;

    aiMovePending.current = true;
    requestBestMove(chessGame.current.fen(), ai.level)
      .then((bestMove) => {
        if (!applyExternalMove(bestMove)) {
          console.warn('Engine produced an illegal move:', bestMove);
        }
      })
      .catch((e) => {
        console.warn('AI move failed:', e);
        setAiRetry((r) => r + 1);
      })
      .finally(() => {
        aiMovePending.current = false;
      });
  }, [ai, aiColor, turn, aiRetry, applyExternalMove]);

  // ── Online: WebSocket event listeners ──
  useEffect(() => {
    if (!multiplayer) return;
    const { socket, playerId, roomId } = multiplayer;

    const applyRemoteMove = (moveResult: MoveResult) => {
      if (!applyExternalMove(moveResult.san)) return;

      awaitingServer.current = false;

      if (moveResult.gameOver) {
        sendGetGameState(socket, { roomId });
      }
    };

    const handleResign = (gameState: SharedGameState) => {
      setSession({ gameState, drawOfferStatus: 'none' });
      onGameStateChangeRef.current?.({
        isCheckmate: false,
        isStalemate: false,
        isDraw: gameState.draw,
        isGameOver: true,
        isCheck: false,
      });
    };

    const handleDrawOffer = (data: { offeredBy: string }) => {
      if (data.offeredBy !== playerId) {
        setSession({ drawOfferStatus: 'received' });
      }
    };

    const handleDrawResponse = (gameState: SharedGameState) => {
      setSession({ gameState, drawOfferStatus: 'none' });
      if (gameState.status === GameStatus.Finished) {
        onGameStateChangeRef.current?.({
          isCheckmate: gameState.checkmate,
          isStalemate: gameState.stalemate,
          isDraw: gameState.result === 'draw' || gameState.draw,
          isGameOver: true,
          isCheck: false,
        });
      }
    };

    const handleGameStateResponse = (gameState: SharedGameState) => {
      setSession({ gameState });
      try {
        chessGame.current = new Chess(gameState.fen);
      } catch {
        return;
      }
      setPieces(fenToPieces(gameState.fen, nodes, materials));
      const nextTurn = chessGame.current.turn();
      setTurn(nextTurn);
      onTurnChangeRef.current?.(nextTurn);
      emitGameState();
    };

    const handleError = (error: { message: string }) => {
      awaitingServer.current = false;
      dispatch({ type: 'deselect' });
      console.warn('WS error:', error.message);
    };

    const handlePlayerDisconnect = () => {
      setSession({ connectionStatus: 'waiting' });
    };

    socket.on(WS.RoomMove, applyRemoteMove);
    socket.on(WS.RoomResignGame, handleResign);
    socket.on(WS.RoomDrawOffer, handleDrawOffer);
    socket.on(WS.RoomDrawResponse, handleDrawResponse);
    socket.on(WS.RoomGameStateResponse, handleGameStateResponse);
    socket.on(WS.RoomError, handleError);
    socket.on(WS.RoomPlayerDisconnect, handlePlayerDisconnect);

    return () => {
      socket.off(WS.RoomMove, applyRemoteMove);
      socket.off(WS.RoomResignGame, handleResign);
      socket.off(WS.RoomDrawOffer, handleDrawOffer);
      socket.off(WS.RoomDrawResponse, handleDrawResponse);
      socket.off(WS.RoomGameStateResponse, handleGameStateResponse);
      socket.off(WS.RoomError, handleError);
      socket.off(WS.RoomPlayerDisconnect, handlePlayerDisconnect);
    };
  }, [multiplayer, applyExternalMove, nodes, materials, setSession, addCapturedPiece]);

  const handleCaptureExit = (piece: Piece) => {
    setCapturingPieces((prev) => prev.filter((p) => p.id !== piece.id));
    addCapturedPiece(piece, captureByRef.current[piece.id] ?? turn);
    delete captureByRef.current[piece.id];
  };

  return {
    nodes,
    materials,
    tableNodes,
    pieces,
    capturingPieces,
    turn,
    selectedId,
    highlightedSquares,
    promoting,
    checkSquare,
    handleSquareClick,
    handlePromotionClick,
    handleCaptureExit,
    isMyTurn,
    isAiTurn,
    controlsRef,
  };
}

export default function Chessboard({
  onTurnChange,
  onGameStateChange,
  multiplayer,
  ai,
  snapEnabled = false,
  controlsRef: controlsRefProp,
  ...props
}: ChessboardProps) {
  const {
    nodes,
    materials,
    tableNodes,
    pieces,
    capturingPieces,
    turn,
    selectedId,
    highlightedSquares,
    promoting,
    checkSquare,
    handleSquareClick,
    handlePromotionClick,
    handleCaptureExit,
    isMyTurn,
    isAiTurn,
    controlsRef,
  } = useChessboard({
    onTurnChange,
    onGameStateChange,
    multiplayer,
    ai,
    controlsRef: controlsRefProp,
  });

  return (
    <>
      <group {...props} dispose={null}>
        <OrbitControls makeDefault ref={controlsRef} enabled />

        <GameCameraIntro
          playerColor={(multiplayer?.playerColor ?? ai?.playerColor ?? null) as PlayerColor | null}
          controlsRef={controlsRef}
        />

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
        {/* table */}
        <mesh // black squares
          geometry={tableNodes.OPM0038_OPM0038_0.geometry}
          position={[0, -16.28, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={29}
        >
          <meshStandardMaterial color="#5c472d" />{' '}
          <Outlines screenspace thickness={0.003} color={'#383838'} />
        </mesh>

        {/* Invisible interaction plane */}
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.01, 0]}
          onClick={(e) => {
            e.stopPropagation();
            if ((multiplayer && !isMyTurn) || isAiTurn) return;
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
        {capturingPieces.map((piece) => (
          <AnimatedPiece
            key={piece.id}
            geometry={piece.geometry}
            material={piece.material}
            position={piece.pos}
            rotation={piece.rotation}
            isSelected={false}
            leaving={true}
            animatePosition={false}
            onLeaveComplete={() => handleCaptureExit(piece)}
            onClick={() => {}}
          ></AnimatedPiece>
        ))}

        <PawnPromotion
          color={turn} // segun que lazo promociona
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
