import { Html } from '@react-three/drei';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LEVEL_ELO_LABELS, type AiLevel } from '../services/stockfishEngine.ts';

const LEVELS: AiLevel[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

interface DifficultyOverlayProps {
  onClose: () => void;
}

export default function DifficultyOverlay({ onClose }: DifficultyOverlayProps) {
  const navigate = useNavigate();
  const [level, setLevel] = useState<AiLevel>(3);
  const [playerColor, setPlayerColor] = useState<'w' | 'b'>('w');

  const handleStart = () => {
    void navigate(`/play?mode=ai&level=${level}&color=${playerColor}`);
  };

  return (
    <Html center position={[0, 0, 0]} style={{ pointerEvents: 'none' }}>
      <div className="overlay-container" onPointerDown={(e) => e.stopPropagation()}>
        <h2 className="overlay-label" style={{ margin: 0 }}>
          Play vs. machine
        </h2>

        <div className="difficulty-color-row">
          <span className="difficulty-color-text">Your color:</span>
          <button
            type="button"
            className={`difficulty-color-btn${playerColor === 'w' ? ' selected' : ''}`}
            onClick={() => setPlayerColor('w')}
            title="Play as White"
          >
            ♔ White
          </button>
          <button
            type="button"
            className={`difficulty-color-btn${playerColor === 'b' ? ' selected' : ''}`}
            onClick={() => setPlayerColor('b')}
            title="Play as Black"
          >
            ♚ Black
          </button>
        </div>

        <div className="difficulty-grid">
          {LEVELS.map((lvl) => (
            <button
              key={lvl}
              type="button"
              className={`difficulty-btn${level === lvl ? ' selected' : ''}`}
              onClick={() => setLevel(lvl)}
            >
              <span className="difficulty-btn-level">{lvl}</span>
              <span className="difficulty-btn-elo">{LEVEL_ELO_LABELS[lvl]}</span>
            </button>
          ))}
        </div>

        <div className="overlay-btn-row">
          <button type="button" className="overlay-btn-primary" onClick={handleStart}>
            Start
          </button>
          <button type="button" className="overlay-btn-secondary" onClick={onClose}>
            Back
          </button>
        </div>
      </div>
    </Html>
  );
}
