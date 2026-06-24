import type { Game } from 'src/domain/aggregates/Game';
import type { GameStatus } from 'src/shared/enums';
import type { Either } from 'src/shared/either';
import type { UnexpectedError } from 'src/shared/domainError';

export const IGameRepository = Symbol('IGameRepository');

export interface IGameRepository {
  findByRoomId(roomId: string): Promise<Either<UnexpectedError, Game | null>>;

  save(game: Game): Promise<Either<UnexpectedError, undefined>>;

  findMany(
    status?: GameStatus,
    limit?: number,
    offset?: number,
  ): Promise<Either<UnexpectedError, { games: Game[]; total: number }>>;

  hydrateOnStartup(): Promise<Either<UnexpectedError, number>>;

  evict(game: Game): void;
}
