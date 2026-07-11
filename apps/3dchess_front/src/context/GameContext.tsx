import {
  createContext,
  use,
  useCallback,
  useMemo,
  useReducer,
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

interface RuntimeState {
  turn: 'w' | 'b';
  localGameState: GameState;
  snapEnabled: boolean;
  showGameOver: boolean;
}

type RuntimeAction =
  | { type: 'setTurn'; value: 'w' | 'b' }
  | { type: 'setLocalGameState'; value: GameState }
  | { type: 'setSnapEnabled'; value: boolean }
  | { type: 'setShowGameOver'; value: boolean }
  | { type: 'resetRuntime' };

const INITIAL_RUNTIME: RuntimeState = {
  turn: 'w',
  localGameState: INITIAL_LOCAL_GAME_STATE,
  snapEnabled: false,
  showGameOver: false,
};

function runtimeReducer(state: RuntimeState, action: RuntimeAction): RuntimeState {
  switch (action.type) {
    case 'setTurn':
      return { ...state, turn: action.value };
    case 'setLocalGameState':
      return { ...state, localGameState: action.value };
    case 'setSnapEnabled':
      return { ...state, snapEnabled: action.value };
    case 'setShowGameOver':
      return { ...state, showGameOver: action.value };
    case 'resetRuntime':
      return INITIAL_RUNTIME;
    default:
      return state;
  }
}

const GameContext = createContext<GameContextValue>(null!);

export function GameContextProvider({ children }: { children: ReactNode }) {
  const [session, setSessionState] = useState<GameSession>(INITIAL_SESSION);
  const [socket, setSocketState] = useState<GameSocket | null>(null);
  const [runtime, dispatch] = useReducer(runtimeReducer, INITIAL_RUNTIME);
  const { turn, localGameState, snapEnabled, showGameOver } = runtime;
  const controlsRef = useRef<ElementRef<typeof OrbitControls> | null>(null);

  const setSession = useCallback((patch: Partial<GameSession>) => {
    setSessionState((prev) => ({ ...prev, ...patch }));
  }, []);

  const setSocket = useCallback((s: GameSocket | null) => {
    setSocketState(s);
  }, []);

  const setTurn = useCallback((t: 'w' | 'b') => dispatch({ type: 'setTurn', value: t }), []);
  const setLocalGameState = useCallback(
    (s: GameState) => dispatch({ type: 'setLocalGameState', value: s }),
    [],
  );
  const setSnapEnabled = useCallback(
    (s: boolean) => dispatch({ type: 'setSnapEnabled', value: s }),
    [],
  );
  const setShowGameOver = useCallback(
    (s: boolean) => dispatch({ type: 'setShowGameOver', value: s }),
    [],
  );

  const clearSession = useCallback(() => {
    setSocketState((prev) => {
      prev?.disconnect();
      return null;
    });
    setSessionState(INITIAL_SESSION);
    dispatch({ type: 'resetRuntime' });
  }, []);

  const value = useMemo(
    () => ({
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
    }),
    [
      session,
      socket,
      setSession,
      setSocket,
      clearSession,
      turn,
      localGameState,
      snapEnabled,
      showGameOver,
      setTurn,
      setLocalGameState,
      setSnapEnabled,
      setShowGameOver,
    ],
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useGameContext() {
  const ctx = use(GameContext);
  if (!ctx) throw new Error('useGameContext must be used within GameContextProvider');
  return ctx;
}
