import { useLocation } from 'react-router-dom';
import { useGameContext } from '../context/GameContext.tsx';
import CameraControls from './CameraControls.tsx';
import GameActions from './GameActions.tsx';
import GameOverScreen from './GameOverScreen.tsx';

export default function DomOverlays() {
  const location = useLocation();
  const isPlayRoute = location.pathname === '/play';
  const searchParams = new URLSearchParams(location.search);
  const mode = searchParams.get('mode');

  const {
    session,
    socket,
    turn,
    localGameState,
    snapEnabled,
    setSnapEnabled,
    showGameOver,
    controlsRef,
  } = useGameContext();

  if (!isPlayRoute) return null;

  const isOnline =
    mode === 'online' &&
    !!socket &&
    !!session.playerColor &&
    !!session.roomId &&
    !!session.playerId;

  return (
    <>
      <CameraControls
        snapEnabled={snapEnabled}
        onSnapToggle={setSnapEnabled}
        playerColor={session.playerColor}
        controlsRef={controlsRef}
      />

      {isOnline && (
        <GameActions
          socket={socket}
          roomId={session.roomId!}
          playerId={session.playerId!}
          drawOfferStatus={session.drawOfferStatus}
          isGameOver={localGameState.isGameOver}
        />
      )}

      {isOnline && showGameOver && (
        <GameOverScreen
          gameState={localGameState}
          sharedGameState={session.gameState}
          playerColor={session.playerColor}
          turn={turn}
        />
      )}
    </>
  );
}
