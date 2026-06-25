import { Inject, Injectable } from '@nestjs/common';
import { IGameRepository } from 'src/domain/repository/IGameRepository';
import { IGameService } from './IGameService';
import {
  GameState,
  MoveResult,
  MoveRecord,
  PaginatedGames,
} from 'src/domain/interfaces/game.interfaces';
import { DomainError, GameNotFound } from 'src/shared/domainError';
import { Either, left, right } from 'src/shared/either';
import { Game } from 'src/domain/aggregates/Game';
import { GameStatus } from 'src/shared/enums';

@Injectable()
export class GameService implements IGameService {
  constructor(
    @Inject(IGameRepository)
    private readonly gameRepository: IGameRepository,
  ) {}

  async createGame(whitePlayerName: string): Promise<Either<DomainError, GameState>> {
    const result = Game.create(whitePlayerName);
    if (result.isLeft()) return left(result.value);

    const game = result.value;
    const saveResult = await this.gameRepository.save(game);
    if (saveResult.isLeft()) return left(saveResult.value);
    return right(game.getState());
  }

  async joinGame(roomId: string, blackPlayerName: string): Promise<Either<DomainError, GameState>> {
    const loaded = await this.loadGame(roomId);
    if (loaded.isLeft()) return left(loaded.value);

    const game = loaded.value;
    const joinResult = game.join(blackPlayerName);
    if (joinResult.isLeft()) return left(joinResult.value);

    const saveResult = await this.gameRepository.save(game);
    if (saveResult.isLeft()) return left(saveResult.value);
    return right(game.getState());
  }

  async leaveGame(roomId: string, playerId: string): Promise<Either<DomainError, void>> {
    const loaded = await this.loadGame(roomId);
    if (loaded.isLeft()) return left(loaded.value);

    const game = loaded.value;
    const leaveResult = game.leave(playerId);
    if (leaveResult.isLeft()) return left(leaveResult.value);

    const deleteResult = await this.gameRepository.delete(roomId);
    if (deleteResult.isLeft()) return left(deleteResult.value);
    return right(undefined);
  }

  async makeMove(
    roomId: string,
    playerId: string,
    from: string,
    to: string,
    promotion?: string,
  ): Promise<Either<DomainError, MoveResult>> {
    const loaded = await this.loadGame(roomId);
    if (loaded.isLeft()) return left(loaded.value);

    const game = loaded.value;
    const moveResult = game.move(playerId, from, to, promotion);
    if (moveResult.isLeft()) return left(moveResult.value);

    const saveResult = await this.gameRepository.save(game);
    if (saveResult.isLeft()) return left(saveResult.value);
    return right(moveResult.value);
  }

  async offerDraw(roomId: string, playerId: string): Promise<Either<DomainError, GameState>> {
    const loaded = await this.loadGame(roomId);
    if (loaded.isLeft()) return left(loaded.value);

    const game = loaded.value;
    const offerResult = game.offerDraw(playerId);
    if (offerResult.isLeft()) return left(offerResult.value);

    const saveResult = await this.gameRepository.save(game);
    if (saveResult.isLeft()) return left(saveResult.value);
    return right(game.getState());
  }

  async respondToDraw(
    roomId: string,
    playerId: string,
    accept: boolean,
  ): Promise<Either<DomainError, GameState>> {
    const loaded = await this.loadGame(roomId);
    if (loaded.isLeft()) return left(loaded.value);

    const game = loaded.value;
    const drawResult = game.respondToDraw(playerId, accept);
    if (drawResult.isLeft()) return left(drawResult.value);

    const saveResult = await this.gameRepository.save(game);
    if (saveResult.isLeft()) return left(saveResult.value);
    return right(game.getState());
  }

  async resign(roomId: string, playerId: string): Promise<Either<DomainError, GameState>> {
    const loaded = await this.loadGame(roomId);
    if (loaded.isLeft()) return left(loaded.value);

    const game = loaded.value;
    const resignResult = game.resign(playerId);
    if (resignResult.isLeft()) return left(resignResult.value);

    const saveResult = await this.gameRepository.save(game);
    if (saveResult.isLeft()) return left(saveResult.value);
    return right(game.getState());
  }

  async getGameState(roomId: string): Promise<Either<DomainError, GameState>> {
    const loaded = await this.loadGame(roomId);
    if (loaded.isLeft()) return left(loaded.value);
    return right(loaded.value.getState());
  }

  async getGameHistory(
    roomId: string,
  ): Promise<Either<DomainError, { moves: MoveRecord[]; pgn: string }>> {
    const loaded = await this.loadGame(roomId);
    if (loaded.isLeft()) return left(loaded.value);
    return right(loaded.value.getHistory());
  }

  async listGames(
    status?: GameStatus,
    limit = 20,
    offset = 0,
  ): Promise<Either<DomainError, PaginatedGames>> {
    const result = await this.gameRepository.findMany(status, limit, offset);
    if (result.isLeft()) return left(result.value);

    const items = result.value.games.map((g) => g.getState());
    return right({ items, total: result.value.total, limit, offset });
  }

  private async loadGame(roomId: string): Promise<Either<DomainError, Game>> {
    const result = await this.gameRepository.findByRoomId(roomId);
    if (result.isLeft()) return left(result.value);
    const game = result.value;
    if (!game) return left(GameNotFound.create(roomId));
    return right(game);
  }
}
