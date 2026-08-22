import { useEffect, useRef } from 'react';
import { useBlocker, useLocation } from 'react-router-dom';
import { useGameContext } from '../context/GameContext.tsx';
import { useCapturedPieces } from '../context/CapturedPiecesContext.tsx';

const LEAVE_MESSAGE = 'Are you sure you want to leave? Your game will be lost.';

export default function NavigationGuard() {
  const location = useLocation();
  const { localGameState, clearSession } = useGameContext();
  const { clearCapturedPieces } = useCapturedPieces();
  const isPlayRoute = location.pathname === '/play';

  // Ref so the blocker callback always reads the latest guard state
  const shouldGuardRef = useRef(false);

  useEffect(() => {
    shouldGuardRef.current = isPlayRoute && !localGameState.isGameOver;
  }, [isPlayRoute, localGameState.isGameOver]);

  // Block React Router in-app navigation (back button, link clicks)
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      shouldGuardRef.current && currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    if (window.confirm(LEAVE_MESSAGE)) {
      clearSession();
      clearCapturedPieces();
      blocker.proceed();
    } else {
      blocker.reset();
    }
  }, [blocker, clearSession, clearCapturedPieces]);

  // Block browser refresh / close tab
  useEffect(() => {
    if (!isPlayRoute || localGameState.isGameOver) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isPlayRoute, localGameState.isGameOver]);

  return null;
}
