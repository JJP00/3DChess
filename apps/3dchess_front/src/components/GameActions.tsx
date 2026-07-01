import { useGameContext, type DrawOfferStatus } from '../context/GameContext.tsx';
import {
  sendDrawOffer,
  sendDrawResponse,
  sendResign,
  type GameSocket,
} from '../services/socket.ts';

interface GameActionsProps {
  socket: GameSocket;
  roomId: string;
  playerId: string;
  drawOfferStatus: DrawOfferStatus;
  isGameOver: boolean;
}

export default function GameActions({
  socket,
  roomId,
  playerId,
  drawOfferStatus,
  isGameOver,
}: GameActionsProps) {
  const { setSession } = useGameContext();

  if (isGameOver) return null;

  let body: React.ReactNode;
  if (drawOfferStatus === 'none') {
    body = (
      <>
        <button
          type="button"
          className="overlay-btn-secondary"
          onClick={() => {
            if (!window.confirm('Are you sure you want to resign? You will lose the game.')) return;
            sendResign(socket, { roomId, playerId });
          }}
        >
          Resign
        </button>
        <button
          type="button"
          className="overlay-btn-secondary"
          onClick={() => {
            sendDrawOffer(socket, { roomId, playerId });
            setSession({ drawOfferStatus: 'offered' });
          }}
        >
          Offer Draw
        </button>
      </>
    );
  } else if (drawOfferStatus === 'offered') {
    body = <span className="game-actions-info">Draw offered — waiting for opponent...</span>;
  } else {
    body = (
      <>
        <button
          type="button"
          className="overlay-btn-primary"
          onClick={() => sendDrawResponse(socket, { roomId, playerId, accept: true })}
        >
          Accept Draw
        </button>
        <button
          type="button"
          className="overlay-btn-secondary"
          onClick={() => sendDrawResponse(socket, { roomId, playerId, accept: false })}
        >
          Decline Draw
        </button>
      </>
    );
  }

  return <div className="game-actions">{body}</div>;
}
