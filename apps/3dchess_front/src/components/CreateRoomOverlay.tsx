import { Html } from '@react-three/drei';
import { useEffect, useReducer } from 'react';
import { useNavigate } from 'react-router-dom';
import { PlayerColor, WS, type GameState as SharedGameState } from '@3dchess/shared';
import { createGame, leaveGame } from '../services/api.ts';
import { connectToGame } from '../services/socket.ts';
import { useGameContext } from '../context/GameContext.tsx';
import type { RoomPlayer } from '../services/apiTypes.ts';
import { useCapturedPieces } from '../context/CapturedPiecesContext.tsx';

type CreateRoomState = {
  playerName: string;
  loading: boolean;
  error: string;
  roomPlayer: RoomPlayer | null;
  copied: boolean;
};

type CreateRoomAction =
  | { type: 'setPlayerName'; value: string }
  | { type: 'setLoading'; value: boolean }
  | { type: 'setError'; value: string }
  | { type: 'setRoomPlayer'; value: RoomPlayer | null }
  | { type: 'setCopied'; value: boolean };

function createRoomReducer(state: CreateRoomState, action: CreateRoomAction): CreateRoomState {
  switch (action.type) {
    case 'setPlayerName':
      return { ...state, playerName: action.value };
    case 'setLoading':
      return { ...state, loading: action.value };
    case 'setError':
      return { ...state, error: action.value };
    case 'setRoomPlayer':
      return { ...state, roomPlayer: action.value };
    case 'setCopied':
      return { ...state, copied: action.value };
    default:
      return state;
  }
}

const initialCreateRoomState: CreateRoomState = {
  playerName: '',
  loading: false,
  error: '',
  roomPlayer: null,
  copied: false,
};

interface CreateRoomOverlayProps {
  onClose: () => void;
}

const COPY_ICON = (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

const CHECK_ICON = (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

/* ── Form subcomponent ────────────────────────────────────── */

interface CreateRoomFormProps {
  playerName: string;
  loading: boolean;
  error: string;
  dispatch: React.Dispatch<CreateRoomAction>;
  onCreate: () => void;
  onClose: () => void;
}

function CreateRoomForm({
  playerName,
  loading,
  error,
  dispatch,
  onCreate,
  onClose,
}: CreateRoomFormProps) {
  return (
    <>
      <label htmlFor="playerName" className="overlay-label">
        Enter your nickname
      </label>
      <input
        id="playerName"
        type="text"
        className="overlay-input"
        style={{ width: '240px' }}
        value={playerName}
        onChange={(e) => dispatch({ type: 'setPlayerName', value: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void onCreate();
        }}
        placeholder="Player name..."
        disabled={loading}
      />
      {error && <span className="overlay-error-text">{error}</span>}
      {loading && <span className="overlay-loading-text">Creating room...</span>}

      <div className="overlay-btn-row">
        <button
          type="button"
          className="overlay-btn-primary"
          onClick={() => void onCreate()}
          disabled={loading}
        >
          Create
        </button>
        <button
          type="button"
          className="overlay-btn-secondary"
          onClick={onClose}
          disabled={loading}
        >
          Back
        </button>
      </div>
    </>
  );
}

/* ── Created-room subcomponent ────────────────────────────── */

interface RoomCreatedResultProps {
  roomPlayer: RoomPlayer;
  copied: boolean;
  onCopy: () => void;
  onLeave: () => void;
}

function RoomCreatedResult({ roomPlayer, copied, onCopy, onLeave }: RoomCreatedResultProps) {
  return (
    <>
      <span className="overlay-success-text">Room created!</span>

      <div className="overlay-room-id">
        <span>
          Room ID: <strong style={{ fontWeight: 700 }}>{roomPlayer.roomId}</strong>
        </span>
        <button
          type="button"
          className={`overlay-copy-btn${copied ? ' copied' : ''}`}
          onClick={onCopy}
          title="Copy to clipboard"
        >
          {copied ? CHECK_ICON : COPY_ICON}
        </button>
      </div>

      <span className="overlay-waiting-text">
        <span className="overlay-waiting-dot" />
        Waiting for opponent...
      </span>

      <button type="button" className="overlay-btn-danger" onClick={() => void onLeave()}>
        Leave Room
      </button>
    </>
  );
}

/* ── Main component ───────────────────────────────────────── */

export default function CreateRoomOverlay({ onClose }: CreateRoomOverlayProps) {
  const { setSession, setSocket, clearSession } = useGameContext();
  const { clearCapturedPieces } = useCapturedPieces();
  const navigate = useNavigate();
  const [state, dispatch] = useReducer(createRoomReducer, initialCreateRoomState);
  const { playerName, loading, error, roomPlayer, copied } = state;

  const handleCreate = async () => {
    if (!playerName.trim()) return;
    dispatch({ type: 'setLoading', value: true });
    dispatch({ type: 'setError', value: '' });
    try {
      const result = await createGame({ playerName: playerName.trim() });
      dispatch({ type: 'setRoomPlayer', value: result });

      setSession({
        roomId: result.roomId,
        playerId: result.playerId,
        playerColor: PlayerColor.White,
        connectionStatus: 'connecting',
      });
    } catch (e) {
      dispatch({
        type: 'setError',
        value: e instanceof Error ? e.message : 'Failed to create room',
      });
    } finally {
      dispatch({ type: 'setLoading', value: false });
    }
  };

  const handleCopy = () => {
    if (!roomPlayer) return;
    navigator.clipboard.writeText(roomPlayer.roomId).catch(() => {});
    dispatch({ type: 'setCopied', value: true });
    setTimeout(() => dispatch({ type: 'setCopied', value: false }), 2000);
  };

  const handleLeave = async () => {
    if (!roomPlayer) return;
    if (!window.confirm('Are you sure you want to leave? The room will be deleted.')) return;
    try {
      await leaveGame({ playerId: roomPlayer.playerId }, roomPlayer.roomId);
    } catch {
      // continue with cleanup even on error
    }
    clearSession();
    clearCapturedPieces();
    dispatch({ type: 'setRoomPlayer', value: null });
    dispatch({ type: 'setCopied', value: false });
  };

  const handleClose = () => {
    onClose();
  };

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (roomPlayer) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [roomPlayer]);

  // Socket + room listeners are created and registered in one synchronous
  // effect body (the socket's connect event can only fire after it returns,
  // so `room:ready` is never missed) and released when this component re-runs
  // or unmounts. The socket stays connected for the game: RoomReady navigates
  // away, and clearSession() owns the disconnect.
  useEffect(() => {
    if (!roomPlayer) return;

    const socket = connectToGame({ roomId: roomPlayer.roomId, playerId: roomPlayer.playerId });
    const onReady = (gameState: SharedGameState) => {
      setSession({ gameState, connectionStatus: 'playing' });
      void navigate('/play?mode=online');
    };
    const onWaiting = (gameState: SharedGameState) => {
      setSession({ gameState, connectionStatus: 'waiting' });
    };
    socket.on(WS.RoomReady, onReady);
    socket.on(WS.RoomWaiting, onWaiting);
    setSocket(socket);

    return () => {
      socket.off(WS.RoomReady, onReady);
      socket.off(WS.RoomWaiting, onWaiting);
    };
  }, [roomPlayer, setSession, setSocket, navigate]);

  return (
    <Html center position={[0, 0, 0]} style={{ pointerEvents: 'none' }}>
      <div className="overlay-container" onPointerDown={(e) => e.stopPropagation()}>
        {!roomPlayer ? (
          <CreateRoomForm
            playerName={playerName}
            loading={loading}
            error={error}
            dispatch={dispatch}
            onCreate={() => void handleCreate()}
            onClose={handleClose}
          />
        ) : (
          <RoomCreatedResult
            roomPlayer={roomPlayer}
            copied={copied}
            onCopy={handleCopy}
            onLeave={() => void handleLeave()}
          />
        )}
      </div>
    </Html>
  );
}
