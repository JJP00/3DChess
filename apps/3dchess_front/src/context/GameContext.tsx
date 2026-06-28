import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ElementRef,
  type ReactNode,
} from 'react';
import { PlayerColor, type GameState as SharedGameState } from '@3dchess/shared';
import type { OrbitControls } from '@react-three/drei';
import type { GameSocket } from '../services/socket.ts';
import type { GameState } from '../types/Gamestate.ts';

export type ConnectionStatus = 'idle' | 'connecting' | 'waiting' | 'playing';
export type DrawOfferStatus = 'none' | 'offered' | 'received';

export interface GameSession {
  roomId: string | null;
  playerId: string | null;
  playerColor: PlayerColor | null;
  gameState: SharedGameState | null;
  connectionStatus: ConnectionStatus;
  drawOfferStatus: DrawOfferStatus;
}

export interface GameContextValue {
  session: GameSession;
  socket: GameSocket | null;
  setSession: (patch: Partial<GameSession>) => void;
  setSocket: (s: GameSocket | null) => void;
  clearSession: () => void;
  turn: 'w' | 'b';
  localGameState: GameState;
  snapEnabled: boolean;
  showGameOver: boolean;
  controlsRef: React.RefObject<ElementRef<typeof OrbitControls> | null>;
  setTurn: (t: 'w' | 'b') => void;
  setLocalGameState: (s: GameState) => void;
  setSnapEnabled: (s: boolean) => void;
  setShowGameOver: (s: boolean) => void;
}

const INITIAL_SESSION: GameSession = {
  roomId: null,
  playerId: null,
  playerColor: null,
  gameState: null,
  connectionStatus: 'idle',
  drawOfferStatus: 'none',
};

const INITIAL_LOCAL_GAME_STATE: GameState = {
  isCheckmate: false,
  isStalemate: false,
  isDraw: false,
  isGameOver: false,
  isCheck: false,
};

const GameContext = createContext<GameContextValue>(null!);

export function GameContextProvider({ children }: { children: ReactNode }) {
  const [session, setSessionState] = useState<GameSession>(INITIAL_SESSION);
  const [socket, setSocketState] = useState<GameSocket | null>(null);
  const [turn, setTurn] = useState<'w' | 'b'>('w');
  const [localGameState, setLocalGameState] = useState<GameState>(INITIAL_LOCAL_GAME_STATE);
  const [snapEnabled, setSnapEnabled] = useState(false);
  const [showGameOver, setShowGameOver] = useState(false);
  const controlsRef = useRef<ElementRef<typeof OrbitControls> | null>(null);

  const setSession = useCallback((patch: Partial<GameSession>) => {
    setSessionState((prev) => ({ ...prev, ...patch }));
  }, []);

  const setSocket = useCallback((s: GameSocket | null) => {
    setSocketState(s);
  }, []);

  const clearSession = useCallback(() => {
    setSocketState((prev) => {
      prev?.disconnect();
      return null;
    });
    setSessionState(INITIAL_SESSION);
    setTurn('w');
    setLocalGameState(INITIAL_LOCAL_GAME_STATE);
    setSnapEnabled(false);
    setShowGameOver(false);
  }, []);

  return (
    <GameContext.Provider
      value={{
        session,
        socket,
        setSession,
        setSocket,
        clearSession,
        turn,
        localGameState,
        snapEnabled,
        showGameOver,
        controlsRef,
        setTurn,
        setLocalGameState,
        setSnapEnabled,
        setShowGameOver,
      }}
    >
      {children}
    </GameContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useGameContext() {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGameContext must be used within GameContextProvider');
  return ctx;
}
