import type { Game } from 'src/domain/aggregates/Game';
import type { GameStatus } from 'src/shared/enums';
import type { Either } from 'src/shared/either';
import type { RepositoryError } from 'src/shared/domainError';

export const IGameRepository = Symbol('IGameRepository');

export interface IGameRepository {
  findByRoomId(roomId: string): Promise<Either<RepositoryError, Game | null>>;

  save(game: Game): Promise<Either<RepositoryError, undefined>>;

  delete(roomId: string): Promise<Either<RepositoryError, undefined>>;

  findMany(
    status?: GameStatus,
    limit?: number,
    offset?: number,
  ): Promise<Either<RepositoryError, { games: Game[]; total: number }>>;

  hydrateOnStartup(): Promise<Either<RepositoryError, number>>;

  evict(game: Game): void;
}
