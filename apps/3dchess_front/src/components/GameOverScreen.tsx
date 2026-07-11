import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PlayerColor, type GameState as SharedGameState } from '@3dchess/shared';
import { useGameContext } from '../context/GameContext.tsx';
import { GameState } from '../types/Gamestate.ts';
import { useCapturedPieces } from '../context/CapturedPiecesContext.tsx';

interface GameOverScreenProps {
  gameState: GameState;
  sharedGameState: SharedGameState | null;
  playerColor: PlayerColor | null;
  turn: 'w' | 'b';
}

function getResultText(
  gameState: GameState,
  sharedGameState: SharedGameState | null,
  playerColor: PlayerColor | null,
  turn: 'w' | 'b',
): { title: string; subtitle: string } {
  const result =
    sharedGameState?.result ??
    (gameState.isCheckmate
      ? 'checkmate'
      : gameState.isStalemate
        ? 'stalemate'
        : gameState.isDraw
          ? 'draw'
          : null);

  const winner =
    sharedGameState?.winner ??
    (gameState.isCheckmate ? (turn === 'w' ? PlayerColor.Black : PlayerColor.White) : null);
  const winnerLabel =
    winner === PlayerColor.White ? 'White' : winner === PlayerColor.Black ? 'Black' : null;
  const you = playerColor;

  if (result === 'resignation') {
    if (you == null)
      return {
        title: `${winnerLabel} Wins by Resignation`,
        subtitle: 'The game ended by resignation',
      };
    return winner === you
      ? { title: 'Opponent Resigned', subtitle: 'You win by resignation' }
      : { title: 'You Resigned', subtitle: 'You forfeited the game' };
  }
  if (result === 'checkmate') {
    if (you == null)
      return { title: `Checkmate! ${winnerLabel} Wins`, subtitle: 'The game ended by checkmate' };
    return winner === you
      ? { title: 'Checkmate! You Win', subtitle: 'Well played!' }
      : { title: 'Checkmate! You Lose', subtitle: 'Better luck next time' };
  }
  if (result === 'stalemate') {
    return { title: 'Stalemate! Draw', subtitle: 'The game ends in a draw' };
  }
  if (result === 'draw') {
    return { title: 'Draw by Agreement', subtitle: 'Both players agreed to a draw' };
  }
  return { title: 'Game Over', subtitle: '' };
}

export default function GameOverScreen({
  gameState,
  sharedGameState,
  playerColor,
  turn,
}: GameOverScreenProps) {
  const navigate = useNavigate();
  const { clearSession } = useGameContext();
  const { clearCapturedPieces } = useCapturedPieces();
  const { title, subtitle } = getResultText(gameState, sharedGameState, playerColor, turn);
  const [hidden, setHidden] = useState(false);

  const handleReturn = () => {
    clearSession();
    clearCapturedPieces();
    void navigate('/');
  };

  if (hidden) {
    return (
      <button type="button" className="game-over-show-btn" onClick={() => setHidden(false)}>
        {title}
      </button>
    );
  }

  return (
    <div className="game-over-overlay">
      <div className="game-over-panel">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
        <div className="overlay-btn-row">
          <button type="button" className="overlay-btn-secondary" onClick={() => setHidden(true)}>
            Hide
          </button>
          <button type="button" className="overlay-btn-primary" onClick={handleReturn}>
            Return to Menu
          </button>
        </div>
      </div>
    </div>
  );
}
