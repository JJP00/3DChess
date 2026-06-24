import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { GameEntity } from 'src/domain/entity/GameEntity';
import { Repository } from 'typeorm';
import { IGameService } from './IGameService';
import { GameMapper } from './GameMapper';
import {
  GameState,
  MoveResult,
  MoveRecord,
  PaginatedGames,
} from 'src/domain/interfaces/game.interfaces';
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
    const chessgame = await this.loadGame(roomId);
    if (chessgame.isLeft()) return left(chessgame.value);

    const joinResult = chessgame.value.join(blackPlayerName);
    if (joinResult.isLeft()) return left(joinResult.value);

    await this.gameRepository.save(GameMapper.toPersistence(chessgame.value));
    return right(chessgame.value.getState());
  }

  async makeMove(
    roomId: string,
    playerId: string,
    from: string,
    to: string,
    promotion?: string,
  ): Promise<Either<DomainError, MoveResult>> {
    const chessGame = await this.loadGame(roomId);
    if (chessGame.isLeft()) return left(chessGame.value);

    const moveResult = chessGame.value.move(playerId, from, to, promotion);
    if (moveResult.isLeft()) return left(moveResult.value);

    await this.gameRepository.save(GameMapper.toPersistence(chessGame.value));
    return right(moveResult.value);
  }

  async offerDraw(roomId: string, playerId: string): Promise<Either<DomainError, GameState>> {
    const chessGame = await this.loadGame(roomId);
    if (chessGame.isLeft()) return left(chessGame.value);

    const offerResult = chessGame.value.offerDraw(playerId);
    if (offerResult.isLeft()) return left(offerResult.value);

    await this.gameRepository.save(GameMapper.toPersistence(offerResult.value));
    return right(offerResult.value.getState());
  }

  async respondToDraw(
    roomId: string,
    playerId: string,
    accept: boolean,
  ): Promise<Either<DomainError, GameState>> {
    const chessGame = await this.loadGame(roomId);
    if (chessGame.isLeft()) return left(chessGame.value);

    const drawResult = chessGame.value.respondToDraw(playerId, accept);
    if (drawResult.isLeft()) return left(drawResult.value);

    await this.gameRepository.save(GameMapper.toPersistence(drawResult.value));
    return right(drawResult.value.getState());
  }

  async resign(roomId: string, playerId: string): Promise<Either<DomainError, GameState>> {
    const chessGame = await this.loadGame(roomId);
    if (chessGame.isLeft()) return left(chessGame.value);

    const resignResult = chessGame.value.resign(playerId);
    if (resignResult.isLeft()) return left(resignResult.value);

    await this.gameRepository.save(GameMapper.toPersistence(resignResult.value));
    return right(resignResult.value.getState());
  }

  async getGameState(roomId: string): Promise<Either<DomainError, GameState>> {
    const chessGame = await this.loadGame(roomId);
    if (chessGame.isLeft()) return left(chessGame.value);
    return right(chessGame.value.getState());
  }

  async getGameHistory(
    roomId: string,
  ): Promise<Either<DomainError, { moves: MoveRecord[]; pgn: string }>> {
    const chessGame = await this.loadGame(roomId);
    if (chessGame.isLeft()) return left(chessGame.value);
    return right(chessGame.value.getHistory());
  }

  async listGames(
    status?: string,
    limit = 20,
    offset = 0,
  ): Promise<Either<DomainError, PaginatedGames>> {
    const result = await this.loadGames(status, limit, offset);
    if (result.isLeft()) return left(result.value);

    const items = result.value.games.map((g) => g.getState());
    return right({ items, total: result.value.total, limit, offset });
  }

  private async loadGame(roomId: string): Promise<Either<DomainError, Game>> {
    const entity = await this.gameRepository.findOneBy({ roomId });
    if (!entity) return left(GameNotFound.create(roomId));
    return GameMapper.toDomain(entity);
  }

  private async loadGames(
    status?: string,
    limit?: number,
    offset?: number,
  ): Promise<Either<DomainError, { games: Game[]; total: number }>> {
    const where = status ? { status: status as GameEntity['status'] } : undefined;

    const [entities, total] = await this.gameRepository.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      take: limit ?? 20,
      skip: offset ?? 0,
    });

    const games: Game[] = [];
    for (const entity of entities) {
      const result = GameMapper.toDomain(entity);
      if (result.isLeft()) return left(result.value);
      games.push(result.value);
    }
    return right({ games, total });
  }
}
