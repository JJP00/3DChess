import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import Chessboard, { type MultiplayerConfig } from '../components/Chessboard.tsx';
import { useGameContext } from '../context/GameContext.tsx';
import CapturedHud from '../components/CapturedHud.tsx';

export default function GameScene() {
  const [searchParams] = useSearchParams();
  const mode = searchParams.get('mode') as 'local' | 'online' | null;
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
        snapEnabled={snapEnabled}
        controlsRef={controlsRef}
      />
    </>
  );
}
