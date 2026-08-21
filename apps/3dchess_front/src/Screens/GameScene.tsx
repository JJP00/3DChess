import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import Chessboard, { type AiConfig, type MultiplayerConfig } from '../components/Chessboard.tsx';
import { useGameContext } from '../context/GameContext.tsx';
import CapturedHud from '../components/CapturedHud.tsx';
import type { AiLevel } from '../services/stockfishEngine.ts';

const AI_LEVELS: AiLevel[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export default function GameScene() {
  const [searchParams] = useSearchParams();
  const mode = searchParams.get('mode') as 'local' | 'online' | 'ai' | null;
  const { session, socket, setTurn, setLocalGameState, setShowGameOver, snapEnabled, controlsRef } =
    useGameContext();

  const multiplayerConfig = useMemo<MultiplayerConfig | undefined>(
    () =>
      mode === 'online' && socket && session.playerColor && session.roomId && session.playerId
        ? {
            socket,
            playerColor: session.playerColor,
            roomId: session.roomId,
            playerId: session.playerId,
          }
        : undefined,
    [mode, socket, session.playerColor, session.roomId, session.playerId],
  );

  const aiConfig = useMemo<AiConfig | undefined>(() => {
    if (mode !== 'ai') return undefined;
    const levelParam = Number(searchParams.get('level'));
    const colorParam = searchParams.get('color');
    const level = AI_LEVELS.find((l) => l === levelParam) ?? 3;
    const playerColor: 'w' | 'b' = colorParam === 'b' ? 'b' : 'w';
    return { level, playerColor };
  }, [mode, searchParams]);

  return (
    <>
      <CapturedHud></CapturedHud>
      <Chessboard
        onTurnChange={setTurn}
        onGameStateChange={(gs) => {
          setLocalGameState(gs);
          if (gs.isGameOver) setShowGameOver(true);
        }}
        multiplayer={multiplayerConfig}
        ai={aiConfig}
        snapEnabled={snapEnabled}
        controlsRef={controlsRef}
      />
    </>
  );
}
