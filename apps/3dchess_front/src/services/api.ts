import { GameState } from '@3dchess/shared';
import { PlayerName, RoomPlayer, MoveHistory, GameListReq, GameList, PlayerId } from './apiTypes';

const API_BASE = import.meta.env.VITE_API_BASE_URL;

//Room creation
export const createGame = async (nameData: PlayerName): Promise<RoomPlayer> => {
  const response = await fetch(`${API_BASE}/games`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(nameData),
  });

  if (!response.ok) {
    const errorData = await response.json();
    if (response.status === 442) {
      throw new Error(errorData.message || 'Name not valid, try another nickname');
    }
    throw new Error(errorData.message || `Failed to create room (HTTP ${response.status})`);
  }

  return response.json() as Promise<RoomPlayer>;
};

export const joinGame = async (nameData: PlayerName, roomId: string): Promise<RoomPlayer> => {
  const response = await fetch(`${API_BASE}/games/${roomId}/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(nameData),
  });

  if (!response.ok) {
    const errorData = await response.json();
    if (response.status === 442) {
      throw new Error(errorData.message || 'Name not valid, try another nickname.');
    }
    if (response.status === 404) {
      throw new Error(errorData.message || `Room with id: ${roomId} not found, try another Id.`);
    }
    if (response.status === 409) {
      throw new Error(errorData.message || `Room with id: ${roomId} full, try another room.`);
    }
    if (response.status === 500) {
      throw new Error(errorData.message || `Unexpected error.`);
    }
    throw new Error(errorData.message || `Failed to join room (HTTP ${response.status})`);
  }

  return response.json() as Promise<RoomPlayer>;
};

export const leaveGame = async (nameData: PlayerId, roomId: string): Promise<boolean> => {
  const response = await fetch(`${API_BASE}/games/${roomId}/leave`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(nameData),
  });

  if (!response.ok) {
    const errorData = await response.json();
    if (response.status === 404) {
      throw new Error(errorData.message || `Room with id: ${roomId} not found, try another Id.`);
    }
    if (response.status === 409) {
      throw new Error(errorData.message || `Room with id: ${roomId} failed, try again.`);
    }
    if (response.status === 500) {
      throw new Error(errorData.message || `Unexpected error.`);
    }
  }

  return true;
};

const getRoomState = async (roomId: string): Promise<GameState> => {
  const response = await fetch(`${API_BASE}/games/${roomId}`);

  if (!response.ok) {
    const errorData = await response.json();
    if (response.status === 404) {
      throw new Error(errorData.message || `Room with id: ${roomId} not found, try another Id.`);
    }
    if (response.status === 500) {
      throw new Error(errorData.message || `Unexpected error.`);
    }
    throw new Error(errorData.message || `Failed to get room state (HTTP ${response.status})`);
  }

  return response.json() as Promise<GameState>;
};

const getMoveHistory = async (roomId: string): Promise<MoveHistory> => {
  const response = await fetch(`${API_BASE}/games/${roomId}/history`);

  if (!response.ok) {
    const errorData = await response.json();
    if (response.status === 404) {
      throw new Error(errorData.message || `Room with id: ${roomId} not found, try another Id.`);
    }
    if (response.status === 500) {
      throw new Error(errorData.message || `Unexpected error.`);
    }
    throw new Error(errorData.message || `Failed to get move history (HTTP ${response.status})`);
  }

  return response.json() as Promise<MoveHistory>;
};

const getGameList = async (gameListReq: GameListReq): Promise<GameList> => {
  const cleanParams: Record<string, string> = {};

  Object.entries(gameListReq).forEach(([key, value]) => {
    if (value !== undefined) {
      cleanParams[key] = String(value); // Convert numbers/enums to string
    }
  });

  const queryString = new URLSearchParams(cleanParams).toString();

  const url = queryString ? `${API_BASE}/games?${queryString}` : `${API_BASE}/games`;

  const response = await fetch(url);

  if (!response.ok) {
    const errorData = await response.json();
    if (response.status === 500) {
      throw new Error(errorData.message || `Unexpected error.`);
    }
    throw new Error(errorData.message || `Failed to get game list (HTTP ${response.status})`);
  }

  return response.json() as Promise<GameList>;
};
