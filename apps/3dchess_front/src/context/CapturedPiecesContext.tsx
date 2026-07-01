import { createContext, use, useCallback, useMemo, useState, type ReactNode } from 'react';
import type { Piece } from '../types/Piece.ts';

export interface CapturedPiecesState {
  whiteCaptured: Piece[];
  blackCaptured: Piece[];
}

export interface CapturedPiecesContextValue {
  capturedPieces: CapturedPiecesState;
  newCapturedIds: Set<string>;
  addCapturedPiece: (piece: Piece, capturedBy: 'w' | 'b') => void;
  clearNewCapturedId: (id: string) => void;
  clearCapturedPieces: () => void;
}

const INITIAL: CapturedPiecesState = {
  whiteCaptured: [],
  blackCaptured: [],
};

const CapturedPiecesContext = createContext<CapturedPiecesContextValue>(null!);

export function CapturedPiecesProvider({ children }: { children: ReactNode }) {
  const [capturedPieces, setCapturedPieces] = useState<CapturedPiecesState>(INITIAL);
  const [newCapturedIds, setNewCapturedIds] = useState<Set<string>>(new Set());

  const addCapturedPiece = useCallback((piece: Piece, capturedBy: 'w' | 'b') => {
    setCapturedPieces((prev) => {
      const key = capturedBy === 'w' ? 'whiteCaptured' : 'blackCaptured';
      if (prev[key].some((p) => p.id === piece.id)) return prev;
      return { ...prev, [key]: [...prev[key], { ...piece }] };
    });
    setNewCapturedIds((prev) => {
      const next = new Set(prev);
      next.add(piece.id);
      return next;
    });
  }, []);

  const clearNewCapturedId = useCallback((id: string) => {
    setNewCapturedIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }, []);

  const clearCapturedPieces = useCallback(() => {
    setCapturedPieces(INITIAL);
    setNewCapturedIds(new Set());
  }, []);

  const value = useMemo(
    () => ({
      capturedPieces,
      newCapturedIds,
      addCapturedPiece,
      clearNewCapturedId,
      clearCapturedPieces,
    }),
    [capturedPieces, newCapturedIds, addCapturedPiece, clearNewCapturedId, clearCapturedPieces],
  );

  return <CapturedPiecesContext.Provider value={value}>{children}</CapturedPiecesContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCapturedPieces() {
  const ctx = use(CapturedPiecesContext);
  if (!ctx) throw new Error('useCapturedPieces must be used within CapturedPiecesProvider');
  return ctx;
}
