import { GameEntity } from 'src/domain/entity/GameEntity';
import { Game } from 'src/domain/aggregates/Game';
import { UniqueEntityID } from 'src/shared/ddd';
import { Either } from 'src/shared/either';
import { DomainError } from 'src/shared/domainError';

export class GameMapper {
  static toDomain(entity: GameEntity): Either<DomainError, Game> {
    return Game.restore(
      {
        gameId: entity.roomId,
        whitePlayerName: entity.whitePlayer,
        whitePlayerId: entity.whitePlayerId,
        blackPlayerName: entity.blackPlayer ?? undefined,
        blackPlayerId: entity.blackPlayerId ?? undefined,
        fen: entity.fen,
        pgn: entity.pgn ?? undefined,
        status: entity.status,
        result: entity.result ?? undefined,
        winner: entity.winner ?? undefined,
        createdAt: entity.createdAt,
        finishedAt: entity.finishedAt ?? undefined,
        lastActivityAt: entity.lastActivityAt,
      },
      UniqueEntityID.create(entity.id),
    );
  }

  static toPersistence(game: Game): Partial<GameEntity> {
    const state = game.getState();
    return {
      id: game.id.value,
      roomId: game.roomId,
      whitePlayer: game.whitePlayerName,
      whitePlayerId: game.whitePlayerId,
      blackPlayer: game.blackPlayerName,
      blackPlayerId: game.blackPlayerId,
      fen: state.fen,
      pgn: game.pgn,
      status: game.status,
      result: game.result,
      winner: game.winner ?? undefined,
      createdAt: game.createdAt,
      finishedAt: game.finishedAt,
      lastActivityAt: game.lastActivityAt,
    };
  }
}
