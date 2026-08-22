import { Html } from '@react-three/drei';
import { useEffect, useReducer } from 'react';
import { useNavigate } from 'react-router-dom';
import { PlayerColor, WS, type GameState as SharedGameState } from '@3dchess/shared';
import { joinGame } from '../services/api.ts';
import { connectToGame } from '../services/socket.ts';
import { useGameContext } from '../context/GameContext.tsx';
import type { RoomPlayer } from '../services/apiTypes.ts';
import { useCapturedPieces } from '../context/CapturedPiecesContext.tsx';

type EnterRoomState = {
  roomId: string;
  playerName: string;
  loading: boolean;
  error: string;
  roomPlayer: RoomPlayer | null;
};

type EnterRoomAction =
  | { type: 'setRoomId'; value: string }
  | { type: 'setPlayerName'; value: string }
  | { type: 'setLoading'; value: boolean }
  | { type: 'setError'; value: string }
  | { type: 'setRoomPlayer'; value: RoomPlayer | null };

function enterRoomReducer(state: EnterRoomState, action: EnterRoomAction): EnterRoomState {
  switch (action.type) {
    case 'setRoomId':
      return { ...state, roomId: action.value };
    case 'setPlayerName':
      return { ...state, playerName: action.value };
    case 'setLoading':
      return { ...state, loading: action.value };
    case 'setError':
      return { ...state, error: action.value };
    case 'setRoomPlayer':
      return { ...state, roomPlayer: action.value };
    default:
      return state;
  }
}

const initialEnterRoomState: EnterRoomState = {
  roomId: '',
  playerName: '',
  loading: false,
  error: '',
  roomPlayer: null,
};

interface EnterRoomOverlayProps {
  onClose: () => void;
}

/* ── Form subcomponent ────────────────────────────────────── */

interface EnterRoomFormProps {
  roomId: string;
  playerName: string;
  loading: boolean;
  error: string;
  dispatch: React.Dispatch<EnterRoomAction>;
  onJoin: () => void;
  onClose: () => void;
}

function EnterRoomForm({
  roomId,
  playerName,
  loading,
  error,
  dispatch,
  onJoin,
  onClose,
}: EnterRoomFormProps) {
  return (
    <>
      <label className="overlay-label" htmlFor="enterRoomId">
        Enter Room
      </label>

      <input
        id="enterRoomId"
        type="text"
        className="overlay-input"
        style={{ width: '220px' }}
        value={roomId}
        onChange={(e) => dispatch({ type: 'setRoomId', value: e.target.value.toUpperCase() })}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void onJoin();
        }}
        placeholder="Room ID"
        aria-label="Room ID"
        disabled={loading}
      />

      <input
        id="enterPlayerName"
        type="text"
        className="overlay-input"
        style={{ width: '220px' }}
        value={playerName}
        onChange={(e) => dispatch({ type: 'setPlayerName', value: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void onJoin();
        }}
        placeholder="Nickname"
        aria-label="Nickname"
        disabled={loading}
      />

      {error && <span className="overlay-error-text">{error}</span>}
      {loading && <span className="overlay-loading-text">Joining room...</span>}

      <div className="overlay-btn-row">
        <button
          type="button"
          className="overlay-btn-primary"
          onClick={() => void onJoin()}
          disabled={loading}
        >
          Join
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

/* ── Joined-room subcomponent ─────────────────────────────── */

interface RoomJoinedResultProps {
  roomPlayer: RoomPlayer;
  onLeave: () => void;
}

function RoomJoinedResult({ roomPlayer, onLeave }: RoomJoinedResultProps) {
  return (
    <>
      <span className="overlay-success-text">Joined!</span>

      <div className="overlay-room-id" style={{ gap: '0.5rem' }}>
        <span>
          Room: <strong style={{ fontWeight: 700 }}>{roomPlayer.roomId}</strong>
        </span>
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

export default function EnterRoomOverlay({ onClose }: EnterRoomOverlayProps) {
  const { setSession, setSocket, clearSession } = useGameContext();
  const { clearCapturedPieces } = useCapturedPieces();
  const navigate = useNavigate();
  const [state, dispatch] = useReducer(enterRoomReducer, initialEnterRoomState);
  const { roomId, playerName, loading, error, roomPlayer } = state;

  const handleJoin = async () => {
    if (!playerName.trim() || !roomId.trim()) return;
    dispatch({ type: 'setLoading', value: true });
    dispatch({ type: 'setError', value: '' });
    try {
      const result = await joinGame({ playerName: playerName.trim() }, roomId.trim());
      dispatch({ type: 'setRoomPlayer', value: result });

      setSession({
        roomId: result.roomId,
        playerId: result.playerId,
        playerColor: PlayerColor.Black,
        connectionStatus: 'connecting',
      });
    } catch (e) {
      dispatch({
        type: 'setError',
        value: e instanceof Error ? e.message : 'Failed to join room',
      });
    } finally {
      dispatch({ type: 'setLoading', value: false });
    }
  };

  const handleLeave = () => {
    if (!roomPlayer) return;
    if (!window.confirm('Are you sure you want to leave the room?')) return;
    clearSession();
    clearCapturedPieces();
    dispatch({ type: 'setRoomPlayer', value: null });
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
          <EnterRoomForm
            roomId={roomId}
            playerName={playerName}
            loading={loading}
            error={error}
            dispatch={dispatch}
            onJoin={() => void handleJoin()}
            onClose={handleClose}
          />
        ) : (
          <RoomJoinedResult roomPlayer={roomPlayer} onLeave={handleLeave} />
        )}
      </div>
    </Html>
  );
}
