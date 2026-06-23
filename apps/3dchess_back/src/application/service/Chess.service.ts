import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { GameEntity } from 'src/domain/entity/GameEntity';
import { Repository } from 'typeorm';
import { GameService } from './GameService';
import { GameState, MoveResult, MoveRecord } from 'src/domain/interfaces/game.interfaces';
import { DomainError } from 'src/shared/domainError';
import { Either } from 'src/shared/either';

@Injectable()
export class TypeORMGameService implements GameService {
  constructor(
    @InjectRepository(GameEntity)
    private readonly gameRepository: Repository<GameEntity>,
  ) {}
  createGame(whitePlayerName: string): Promise<Either<DomainError, GameState>> {
    throw new Error('Method not implemented.');
  }
  joinGame(roomId: string, blackPlayerName: string): Promise<Either<DomainError, GameState>> {
    throw new Error('Method not implemented.');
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
}
