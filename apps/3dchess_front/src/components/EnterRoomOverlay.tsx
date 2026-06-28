import { Html } from '@react-three/drei';
import { useEffect, useRef, useState } from 'react';
import { joinGame } from '../services/api.ts';
import { connectToGame, disconnectFromGame, type GameSocket } from '../services/socket.ts';
import type { RoomPlayer } from '../services/apiTypes.ts';

interface EnterRoomOverlayProps {
  onClose: () => void;
}

export default function EnterRoomOverlay({ onClose }: EnterRoomOverlayProps) {
  const [roomId, setRoomId] = useState('');
  const [playerName, setPlayerName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [roomPlayer, setRoomPlayer] = useState<RoomPlayer | null>(null);
  const socketRef = useRef<GameSocket | null>(null);

  const handleJoin = async () => {
    if (!playerName.trim() || !roomId.trim()) return;
    setLoading(true);
    setError('');
    try {
      const result = await joinGame({ playerName: playerName.trim() }, roomId.trim());
      setRoomPlayer(result);

      const socket = connectToGame({ roomId: result.roomId, playerId: result.playerId });
      socketRef.current = socket;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to join room');
    } finally {
      setLoading(false);
    }
  };

  const handleLeave = async () => {
    if (!roomPlayer) return;
    if (!window.confirm('Are you sure you want to leave the room?')) return;
    if (socketRef.current) {
      disconnectFromGame(socketRef.current);
      socketRef.current = null;
    }
    setRoomPlayer(null);
  };

  const handleClose = () => {
    if (socketRef.current) {
      disconnectFromGame(socketRef.current);
      socketRef.current = null;
    }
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

  useEffect(() => {
    return () => {
      if (socketRef.current) {
        disconnectFromGame(socketRef.current);
        socketRef.current = null;
      }
    };
  }, []);

  const inputStyle = {
    padding: '0.65rem 1rem',
    fontSize: '1rem',
    borderRadius: '12px',
    border: '2px solid rgba(26, 26, 46, 0.12)',
    background: 'rgba(255,255,255,0.65)',
    color: '#1a1a2e',
    outline: 'none',
    width: '220px',
    textAlign: 'center' as const,
    transition: 'border-color 0.2s, box-shadow 0.2s',
  };

  const onInputFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    e.currentTarget.style.borderColor = 'rgba(252, 127, 3, 0.6)';
    e.currentTarget.style.boxShadow = '0 0 0 3px rgba(252, 127, 3, 0.15)';
  };

  const onInputBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    e.currentTarget.style.borderColor = 'rgba(26, 26, 46, 0.12)';
    e.currentTarget.style.boxShadow = 'none';
  };

  return (
    <Html center position={[0, 0, 0]} style={{ pointerEvents: 'none' }}>
      <div
        style={{
          width: '420px',
          minHeight: '180px',
          background: 'rgba(173, 216, 230, 0.92)',
          backdropFilter: 'blur(12px) saturate(1.1)',
          borderRadius: '20px',
          border: '1px solid rgba(255,255,255,0.5)',
          boxShadow:
            '0 12px 40px rgba(0,0,0,0.12), 0 4px 12px rgba(0,0,0,0.08), inset 0 1px 0 rgba(255,255,255,0.4)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '1rem',
          padding: '2.25rem 2rem',
          fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
          color: '#1a1a2e',
          pointerEvents: 'auto',
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {!roomPlayer ? (
          <>
            <label
              style={{
                fontSize: '1.2rem',
                fontWeight: 700,
                color: '#1a1a2e',
                letterSpacing: '-0.01em',
              }}
            >
              Enter Room
            </label>

            <input
              id="enterRoomId"
              type="text"
              value={roomId}
              onChange={(e) => setRoomId(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleJoin();
              }}
              placeholder="Room ID"
              disabled={loading}
              autoFocus
              style={inputStyle}
              onFocus={onInputFocus}
              onBlur={onInputBlur}
            />

            <input
              id="enterPlayerName"
              type="text"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleJoin();
              }}
              placeholder="Nickname"
              disabled={loading}
              style={inputStyle}
              onFocus={onInputFocus}
              onBlur={onInputBlur}
            />

            {error && (
              <span
                style={{
                  color: '#fa4343',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  textAlign: 'center',
                }}
              >
                {error}
              </span>
            )}
            {loading && (
              <span style={{ color: '#555', fontSize: '0.85rem', fontWeight: 500 }}>
                Joining room...
              </span>
            )}

            <div style={{ display: 'flex', gap: '1rem', marginTop: '0.25rem' }}>
              <button
                onClick={() => void handleJoin()}
                disabled={loading}
                style={{
                  padding: '0.6rem 2rem',
                  fontSize: '1rem',
                  fontWeight: 700,
                  borderRadius: '12px',
                  border: 'none',
                  background: '#fc7f03',
                  color: '#fff',
                  cursor: loading ? 'default' : 'pointer',
                  opacity: loading ? 0.6 : 1,
                  boxShadow: '0 4px 14px rgba(252, 127, 3, 0.35)',
                  transition: 'transform 0.15s, box-shadow 0.15s, opacity 0.15s',
                }}
                onMouseEnter={(e) => {
                  if (!loading) {
                    e.currentTarget.style.transform = 'translateY(-2px)';
                    e.currentTarget.style.boxShadow = '0 6px 20px rgba(252, 127, 3, 0.45)';
                  }
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'translateY(0)';
                  e.currentTarget.style.boxShadow = '0 4px 14px rgba(252, 127, 3, 0.35)';
                }}
              >
                Join
              </button>
              <button
                onClick={handleClose}
                disabled={loading}
                style={{
                  padding: '0.6rem 2rem',
                  fontSize: '1rem',
                  fontWeight: 700,
                  borderRadius: '12px',
                  border: '2px solid rgba(26, 26, 46, 0.15)',
                  background: 'rgba(255,255,255,0.4)',
                  color: '#1a1a2e',
                  cursor: loading ? 'default' : 'pointer',
                  opacity: loading ? 0.6 : 1,
                  transition: 'transform 0.15s, background 0.15s',
                }}
                onMouseEnter={(e) => {
                  if (!loading) {
                    e.currentTarget.style.transform = 'translateY(-2px)';
                    e.currentTarget.style.background = 'rgba(255,255,255,0.65)';
                  }
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'translateY(0)';
                  e.currentTarget.style.background = 'rgba(255,255,255,0.4)';
                }}
              >
                Back
              </button>
            </div>
          </>
        ) : (
          <>
            <span
              style={{
                fontSize: '1.3rem',
                fontWeight: 800,
                color: '#fa4343',
                letterSpacing: '-0.01em',
              }}
            >
              Joined!
            </span>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                background: 'rgba(255,255,255,0.55)',
                padding: '0.5rem 1rem',
                borderRadius: '12px',
                border: '1px solid rgba(26, 26, 46, 0.1)',
                fontSize: '0.95rem',
                color: '#1a1a2e',
              }}
            >
              <span>
                Room: <strong style={{ fontWeight: 700 }}>{roomPlayer.roomId}</strong>
              </span>
            </div>

            <span
              style={{
                fontSize: '0.9rem',
                color: '#555',
                fontWeight: 500,
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
              }}
            >
              <span
                style={{
                  display: 'inline-block',
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  background: '#4caf50',
                  animation: 'enterPulse 2s infinite',
                }}
              />
              Waiting for opponent...
            </span>

            <style>{`
              @keyframes enterPulse {
                0% { opacity: 1; transform: scale(1); }
                50% { opacity: 0.5; transform: scale(1.2); }
                100% { opacity: 1; transform: scale(1); }
              }
            `}</style>

            <button
              onClick={() => void handleLeave()}
              style={{
                marginTop: '0.25rem',
                padding: '0.5rem 1.75rem',
                fontSize: '0.9rem',
                fontWeight: 700,
                borderRadius: '12px',
                border: '2px solid rgba(250, 67, 67, 0.3)',
                background: 'rgba(250, 67, 67, 0.08)',
                color: '#fa4343',
                cursor: 'pointer',
                transition: 'transform 0.15s, background 0.15s',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-2px)';
                e.currentTarget.style.background = 'rgba(250, 67, 67, 0.15)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.background = 'rgba(250, 67, 67, 0.08)';
              }}
            >
              Leave Room
            </button>
          </>
        )}
      </div>
    </Html>
  );
}
