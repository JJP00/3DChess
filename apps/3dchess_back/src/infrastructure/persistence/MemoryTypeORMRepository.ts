import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import { GameEntity } from 'src/domain/entity/GameEntity';
import { Game } from 'src/domain/aggregates/Game';
import { GameMapper } from './GameMapper';
import { IGameRepository } from 'src/domain/repository/IGameRepository';
import { GameStatus } from 'src/shared/enums';
import { Either, left, right } from 'src/shared/either';
import { RepositoryError } from 'src/shared/domainError';

const HYDRATE_LIMIT = 20;
const IDLE_TIMEOUT_MS = 10 * 60 * 1000;
const SWEEP_INTERVAL_MS = 5 * 60 * 1000;

@Injectable()
export class MemoryTypeORMRepository implements IGameRepository, OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MemoryTypeORMRepository.name);
  private readonly cache = new Map<string, Game>();
  private sweepTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    @InjectRepository(GameEntity)
    private readonly gameRepository: Repository<GameEntity>,
  ) {}

  async onModuleInit(): Promise<void> {
    const result = await this.hydrateOnStartup();
    if (result.isLeft()) {
      this.logger.error('Failed to hydrate game cache on startup', result.value);
    }
    this.sweepTimer = setInterval(() => this.evictIdleGames(), SWEEP_INTERVAL_MS);
  }

  onModuleDestroy(): void {
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
  }

  async hydrateOnStartup(): Promise<Either<RepositoryError, number>> {
    try {
      const cutoff = new Date(Date.now() - IDLE_TIMEOUT_MS).toISOString();
      const entities = await this.gameRepository.find({
        where: [
          { status: GameStatus.Waiting, createdAt: MoreThan(cutoff) },
          { status: GameStatus.Active, lastActivityAt: MoreThan(cutoff) },
        ],
        order: { createdAt: 'DESC' },
        take: HYDRATE_LIMIT,
      });
      let count = 0;
      for (const entity of entities) {
        const result = GameMapper.toDomain(entity);
        if (result.isLeft()) {
          this.logger.warn(
            `Skipping corrupt game ${entity.roomId} during hydration: ${result.value.errorMessage}`,
          );
          continue;
        }
        this.cache.set(result.value.roomId, result.value);
        count++;
      }
      this.logger.log(`Hydrated ${count} recent game(s) into memory cache`);
      return right(count);
    } catch (err) {
      return left(RepositoryError.create(err));
    }
  }

  //elimina de memoria juegos que son mas de X minutos o que esta ya terminados.
  private evictIdleGames(): void {
    const now = Date.now();
    let evicted = 0;
    for (const [roomId, game] of this.cache) {
      const isFinished = game.status === GameStatus.Finished;
      const isIdle = now - new Date(game.lastActivityAt).getTime() > IDLE_TIMEOUT_MS;
      if (isFinished || isIdle) {
        this.cache.delete(roomId);
        evicted++;
        this.logger.debug(
          `Evicted game ${roomId} from memory cache (${isFinished ? 'finished' : 'idle'})`,
        );
      }
    }
    if (evicted > 0) {
      this.logger.log(`Sweep evicted ${evicted} game(s), cache size now ${this.cache.size}`);
    }
  }

  async findByRoomId(roomId: string): Promise<Either<RepositoryError, Game | null>> {
    const cached = this.cache.get(roomId);
    if (cached) return right(cached);

    try {
      const entity = await this.gameRepository.findOneBy({ roomId });
      if (!entity) return right(null);

      const result = GameMapper.toDomain(entity);
      if (result.isLeft()) {
        this.logger.warn(`Corrupt game ${roomId}: ${result.value.errorMessage}`);
        return right(null);
      }

      const game = result.value;
      if (game.status !== GameStatus.Finished) {
        this.cache.set(roomId, game);
      }
      return right(game);
    } catch (err) {
      return left(RepositoryError.create(err));
    }
  }

  async save(game: Game): Promise<Either<RepositoryError, undefined>> {
    this.cache.set(game.roomId, game);
    try {
      await this.gameRepository.save(GameMapper.toPersistence(game));
      if (game.status === GameStatus.Finished) {
        this.cache.delete(game.roomId);
        this.logger.debug(`Evicted finished game ${game.roomId} from memory cache`);
      }
      return right(undefined);
    } catch (err) {
      this.cache.delete(game.roomId);
      return left(RepositoryError.create(err));
    }
  }

  async findMany(
    status?: GameStatus,
    limit = 20,
    offset = 0,
  ): Promise<Either<RepositoryError, { games: Game[]; total: number }>> {
    try {
      const where = status ? { status } : undefined;
      const [entities, total] = await this.gameRepository.findAndCount({
        where,
        order: { createdAt: 'DESC' },
        take: limit,
        skip: offset,
      });

      const games: Game[] = [];
      for (const entity of entities) {
        const result = GameMapper.toDomain(entity);
        if (result.isLeft()) {
          this.logger.warn(
            `Skipping corrupt game ${entity.roomId} in list: ${result.value.errorMessage}`,
          );
          continue;
        }
        games.push(result.value);
      }
      return right({ games, total });
    } catch (err) {
      return left(RepositoryError.create(err));
    }
  }

  evict(game: Game): void {
    this.cache.delete(game.roomId);
  }

  async delete(roomId: string): Promise<Either<RepositoryError, undefined>> {
    this.cache.delete(roomId);
    try {
      await this.gameRepository.delete({ roomId });
      this.logger.debug(`Deleted game ${roomId} from memory and persistence`);
      return right(undefined);
    } catch (err) {
      return left(RepositoryError.create(err));
    }
  }
}
