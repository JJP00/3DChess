import type { Either } from 'src/shared/either';
import type { DomainError } from 'src/shared/domainError';
import type {
  GameState,
  MoveResult,
  MoveRecord,
  PaginatedGames,
} from 'src/domain/interfaces/game.interfaces';

export const IGameService = Symbol('IGameService');

export interface IGameService {
  createGame(whitePlayerName: string): Promise<Either<DomainError, GameState>>;
  joinGame(roomId: string, blackPlayerName: string): Promise<Either<DomainError, GameState>>;
  leaveGame(roomId: string, playerId: string): Promise<Either<DomainError, void>>;
  makeMove(
    roomId: string,
    playerId: string,
    from: string,
    to: string,
    promotion?: string,
  ): Promise<Either<DomainError, MoveResult>>;
  offerDraw(roomId: string, playerId: string): Promise<Either<DomainError, GameState>>;
  respondToDraw(
    roomId: string,
    playerId: string,
    accept: boolean,
  ): Promise<Either<DomainError, GameState>>;
  resign(roomId: string, playerId: string): Promise<Either<DomainError, GameState>>;
  getGameState(roomId: string): Promise<Either<DomainError, GameState>>;
  getGameHistory(
    roomId: string,
  ): Promise<Either<DomainError, { moves: MoveRecord[]; pgn: string }>>;
  listGames(
    status?: string,
    limit?: number,
    offset?: number,
  ): Promise<Either<DomainError, PaginatedGames>>;
}
