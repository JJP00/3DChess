import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { GameEntity } from 'src/domain/entity/GameEntity';
import { Repository } from 'typeorm';
import { IGameService } from './IGameService';
import { GameMapper } from './GameMapper';
import { GameState, MoveResult, MoveRecord } from 'src/domain/interfaces/game.interfaces';
import { DomainError, GameNotFound } from 'src/shared/domainError';
import { Either, left, right } from 'src/shared/either';
import { Game } from 'src/domain/aggregates/Game';

@Injectable()
export class TypeORMGameService implements IGameService {
  constructor(
    @InjectRepository(GameEntity)
    private readonly gameRepository: Repository<GameEntity>,
  ) {}

  async createGame(whitePlayerName: string): Promise<Either<DomainError, GameState>> {
    const result = Game.create(whitePlayerName);
    if (result.isLeft()) return left(result.value);

    const game = result.value;
    await this.gameRepository.save(GameMapper.toPersistence(game));
    return right(game.getState());
  }

  async joinGame(roomId: string, blackPlayerName: string): Promise<Either<DomainError, GameState>> {
    const loaded = await this.loadGame(roomId);
    if (loaded.isLeft()) return left(loaded.value);

    const joinResult = loaded.value.join(blackPlayerName);
    if (joinResult.isLeft()) return left(joinResult.value);

    await this.gameRepository.save(GameMapper.toPersistence(loaded.value));
    return right(loaded.value.getState());
  }

  makeMove(
    roomId: string,
    playerId: string,
    from: string,
    to: string,
    promotion?: string,
  ): Promise<Either<DomainError, MoveResult>> {
    throw new Error('Method not implemented.');
  }

  offerDraw(roomId: string, playerId: string): Promise<Either<DomainError, GameState>> {
    throw new Error('Method not implemented.');
  }

  respondToDraw(
    roomId: string,
    playerId: string,
    accept: boolean,
  ): Promise<Either<DomainError, GameState>> {
    throw new Error('Method not implemented.');
  }

  resign(roomId: string, playerId: string): Promise<Either<DomainError, GameState>> {
    throw new Error('Method not implemented.');
  }

  getGameState(roomId: string): Promise<Either<DomainError, GameState>> {
    throw new Error('Method not implemented.');
  }

  getGameHistory(
    roomId: string,
  ): Promise<Either<DomainError, { moves: MoveRecord[]; pgn: string }>> {
    throw new Error('Method not implemented.');
  }

  listGames(status?: string): Promise<Either<DomainError, GameState[]>> {
    throw new Error('Method not implemented.');
  }

  private async loadGame(roomId: string): Promise<Either<DomainError, Game>> {
    const entity = await this.gameRepository.findOneBy({ roomId });
    if (!entity) return left(GameNotFound.create(roomId));
    return GameMapper.toDomain(entity);
  }
}
