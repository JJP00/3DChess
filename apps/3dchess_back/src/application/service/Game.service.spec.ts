import { GameService } from './Game.service';
import { IGameRepository } from 'src/domain/repository/IGameRepository';
import { Game } from 'src/domain/aggregates/Game';
import { GameError, GameNotFound, RepositoryError } from 'src/shared/domainError';
import { left, right } from 'src/shared/either';
import { GameStatus, GameResult, PlayerColor } from 'src/shared/enums';

function mockRepo(overrides?: Partial<IGameRepository>): IGameRepository {
  return {
    findByRoomId: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
    findMany: jest.fn(),
    hydrateOnStartup: jest.fn(),
    evict: jest.fn(),
    ...overrides,
  };
}

function createWaitingGame(): Game {
  const result = Game.create('WhitePlayer');
  if (result.isLeft()) throw new Error('Failed to create game');
  return result.value;
}

function createActiveGame(): Game {
  const game = createWaitingGame();
  const joinResult = game.join('BlackPlayer');
  if (joinResult.isLeft()) throw new Error('Failed to join game');
  return game;
}

describe('GameService', () => {
  let service: GameService;
  let repo: IGameRepository;

  beforeEach(() => {
    repo = mockRepo();
    service = new GameService(repo);
  });

  describe('createGame', () => {
    it('should create a game and return its state (happy path)', async () => {
      jest.spyOn(repo, 'save').mockResolvedValue(right(undefined));

      const result = await service.createGame('WhitePlayer');

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.gameId).toMatch(/^[1-9A-HJ-NP-Z]{8}$/);
        expect(result.value.players.white).toBe('WhitePlayer');
        expect(result.value.status).toBe(GameStatus.Waiting);
      }
      expect(repo.save).toHaveBeenCalledTimes(1);
    });

    it('should fail when white player name is invalid', async () => {
      const result = await service.createGame('ab');

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe('Player name must be at least 3 characters long');
      }
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('should fail when save fails', async () => {
      jest.spyOn(repo, 'save').mockResolvedValue(left(RepositoryError.create('DB error')));

      const result = await service.createGame('WhitePlayer');

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe('Invalid game status: DB error');
      }
    });
  });

  describe('joinGame', () => {
    it('should join a waiting game and return state (happy path)', async () => {
      const game = createWaitingGame();
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(game));
      jest.spyOn(repo, 'save').mockResolvedValue(right(undefined));

      const result = await service.joinGame(game.roomId, 'BlackPlayer');

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.players.black).toBe('BlackPlayer');
        expect(result.value.status).toBe(GameStatus.Active);
      }
      expect(repo.save).toHaveBeenCalledTimes(1);
    });

    it('should fail when game is not found', async () => {
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(null));

      const result = await service.joinGame('NONEXIST', 'BlackPlayer');

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value).toBeInstanceOf(GameNotFound);
        expect(result.value.errorMessage).toContain('NONEXIST');
      }
    });

    it('should fail when join is rejected by the domain', async () => {
      const game = createWaitingGame();
      game.join('BlackPlayer'); // already joined, not waiting anymore
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(game));

      const result = await service.joinGame(game.roomId, 'AnotherPlayer');

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe('Game is not waiting for an opponent');
      }
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('should fail when save fails after join', async () => {
      const game = createWaitingGame();
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(game));
      jest.spyOn(repo, 'save').mockResolvedValue(left(RepositoryError.create('DB error')));

      const result = await service.joinGame(game.roomId, 'BlackPlayer');

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe('Invalid game status: DB error');
      }
    });
  });

  describe('leaveGame', () => {
    it('should let white leave a waiting game and delete it (happy path)', async () => {
      const game = createWaitingGame();
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(game));
      jest.spyOn(repo, 'delete').mockResolvedValue(right(undefined));

      const result = await service.leaveGame(game.roomId, game.whitePlayerId);

      expect(result.isRight()).toBe(true);
      expect(repo.delete).toHaveBeenCalledWith(game.roomId);
    });

    it('should fail when game is not found', async () => {
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(null));

      const result = await service.leaveGame('NONEXIST', 'some-id');

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value).toBeInstanceOf(GameNotFound);
      }
    });

    it('should fail when leave is rejected by the domain', async () => {
      const game = createActiveGame();
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(game));

      const result = await service.leaveGame(game.roomId, game.whitePlayerId);

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value).toBeInstanceOf(GameError);
        expect(result.value.errorMessage).toBe('Only games waiting for an opponent can be left');
      }
      expect(repo.delete).not.toHaveBeenCalled();
    });

    it('should fail when delete fails', async () => {
      const game = createWaitingGame();
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(game));
      jest.spyOn(repo, 'delete').mockResolvedValue(left(RepositoryError.create('DB error')));

      const result = await service.leaveGame(game.roomId, game.whitePlayerId);

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe('Invalid game status: DB error');
      }
    });
  });

  describe('makeMove', () => {
    it('should execute a valid move and return result (happy path)', async () => {
      const game = createActiveGame();
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(game));
      jest.spyOn(repo, 'save').mockResolvedValue(right(undefined));

      const result = await service.makeMove(game.roomId, game.whitePlayerId, 'e2', 'e4');

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.san).toBe('e4');
        expect(result.value.from).toBe('e2');
        expect(result.value.to).toBe('e4');
        expect(result.value.color).toBe(PlayerColor.White);
        expect(result.value.turn).toBe(PlayerColor.Black);
      }
      expect(repo.save).toHaveBeenCalledTimes(1);
    });

    it('should fail when game is not found', async () => {
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(null));

      const result = await service.makeMove('NONEXIST', 'id', 'e2', 'e4');

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value).toBeInstanceOf(GameNotFound);
      }
    });

    it('should fail when move is illegal', async () => {
      const game = createActiveGame();
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(game));

      const result = await service.makeMove(game.roomId, game.whitePlayerId, 'e2', 'e5');

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value).toBeInstanceOf(GameError);
        expect(result.value.errorMessage).toBe('Illegal move');
      }
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('should fail when it is not the player turn', async () => {
      const game = createActiveGame();
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(game));

      const result = await service.makeMove(game.roomId, game.blackPlayerId!, 'e7', 'e5');

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value).toBeInstanceOf(GameError);
        expect(result.value.errorMessage).toBe('Not your turn');
      }
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('should fail when save fails after move', async () => {
      const game = createActiveGame();
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(game));
      jest.spyOn(repo, 'save').mockResolvedValue(left(RepositoryError.create('DB error')));

      const result = await service.makeMove(game.roomId, game.whitePlayerId, 'e2', 'e4');

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe('Invalid game status: DB error');
      }
    });

    it('should handle pawn promotion', async () => {
      const game = createActiveGame();
      const whiteId = game.whitePlayerId;
      const blackId = game.blackPlayerId!;
      // 1.f4 e5 2.fxe5 d6 3.exd6 c6
      game.move(whiteId, 'f2', 'f4');
      game.move(blackId, 'e7', 'e5');
      game.move(whiteId, 'f4', 'e5');
      game.move(blackId, 'd7', 'd6');
      game.move(whiteId, 'e5', 'd6');
      game.move(blackId, 'c7', 'c6');

      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(game));
      jest.spyOn(repo, 'save').mockResolvedValue(right(undefined));

      const result = await service.makeMove(game.roomId, whiteId, 'd6', 'd7');

      expect(result.isRight()).toBe(true);
      expect(repo.save).toHaveBeenCalledTimes(1);
    });
  });

  describe('offerDraw', () => {
    it('should offer a draw in an active game (happy path)', async () => {
      const game = createActiveGame();
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(game));
      jest.spyOn(repo, 'save').mockResolvedValue(right(undefined));

      const result = await service.offerDraw(game.roomId, game.whitePlayerId);

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.pendingDrawOffer).not.toBeNull();
      }
      expect(repo.save).toHaveBeenCalledTimes(1);
    });

    it('should fail when game is not found', async () => {
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(null));

      const result = await service.offerDraw('NONEXIST', 'id');

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value).toBeInstanceOf(GameNotFound);
      }
    });

    it('should fail when domain rejects the draw offer', async () => {
      const game = createWaitingGame();
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(game));

      const result = await service.offerDraw(game.roomId, game.whitePlayerId);

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value).toBeInstanceOf(GameError);
        expect(result.value.errorMessage).toBe('Cannot offer draw — waiting for opponent');
      }
      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('respondToDraw', () => {
    it('should accept a draw and finish the game (happy path)', async () => {
      const game = createActiveGame();
      game.offerDraw(game.whitePlayerId);
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(game));
      jest.spyOn(repo, 'save').mockResolvedValue(right(undefined));

      const result = await service.respondToDraw(game.roomId, game.blackPlayerId!, true);

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.status).toBe(GameStatus.Finished);
        expect(result.value.result).toBe(GameResult.Draw);
      }
      expect(repo.save).toHaveBeenCalledTimes(1);
    });

    it('should reject a draw and clear the offer (happy path)', async () => {
      const game = createActiveGame();
      game.offerDraw(game.whitePlayerId);
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(game));
      jest.spyOn(repo, 'save').mockResolvedValue(right(undefined));

      const result = await service.respondToDraw(game.roomId, game.blackPlayerId!, false);

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.pendingDrawOffer).toBeNull();
        expect(result.value.status).toBe(GameStatus.Active);
      }
      expect(repo.save).toHaveBeenCalledTimes(1);
    });

    it('should fail when game is not found', async () => {
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(null));

      const result = await service.respondToDraw('NONEXIST', 'id', true);

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value).toBeInstanceOf(GameNotFound);
      }
    });

    it('should fail when domain rejects the response', async () => {
      const game = createActiveGame();
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(game));

      // no pending draw offer, so respondToDraw should fail
      const result = await service.respondToDraw(game.roomId, game.blackPlayerId!, true);

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value).toBeInstanceOf(GameError);
        expect(result.value.errorMessage).toBe('No pending draw offer');
      }
      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('resign', () => {
    it('should let white resign and give black the win (happy path)', async () => {
      const game = createActiveGame();
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(game));
      jest.spyOn(repo, 'save').mockResolvedValue(right(undefined));

      const result = await service.resign(game.roomId, game.whitePlayerId);

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.status).toBe(GameStatus.Finished);
        expect(result.value.result).toBe(GameResult.Resignation);
        expect(result.value.winner).toBe(PlayerColor.Black);
      }
      expect(repo.save).toHaveBeenCalledTimes(1);
    });

    it('should fail when game is not found', async () => {
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(null));

      const result = await service.resign('NONEXIST', 'id');

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value).toBeInstanceOf(GameNotFound);
      }
    });

    it('should fail when domain rejects resignation', async () => {
      const game = createWaitingGame();
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(game));

      const result = await service.resign(game.roomId, game.whitePlayerId);

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value).toBeInstanceOf(GameError);
        expect(result.value.errorMessage).toBe('Game is not active');
      }
      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('getGameState', () => {
    it('should return the current game state (happy path)', async () => {
      const game = createActiveGame();
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(game));

      const result = await service.getGameState(game.roomId);

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.gameId).toBe(game.roomId);
        expect(result.value.players.white).toBe('WhitePlayer');
        expect(result.value.players.black).toBe('BlackPlayer');
        expect(result.value.status).toBe(GameStatus.Active);
      }
    });

    it('should fail when game is not found', async () => {
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(null));

      const result = await service.getGameState('NONEXIST');

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value).toBeInstanceOf(GameNotFound);
      }
    });
  });

  describe('getGameHistory', () => {
    it('should return move history (happy path)', async () => {
      const game = createActiveGame();
      game.move(game.whitePlayerId, 'e2', 'e4');
      game.move(game.blackPlayerId!, 'e7', 'e5');
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(game));

      const result = await service.getGameHistory(game.roomId);

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.moves).toHaveLength(2);
        expect(result.value.moves[0].san).toBe('e4');
        expect(result.value.moves[1].san).toBe('e5');
        expect(result.value.pgn).toContain('1. e4 e5');
      }
    });

    it('should fail when game is not found', async () => {
      jest.spyOn(repo, 'findByRoomId').mockResolvedValue(right(null));

      const result = await service.getGameHistory('NONEXIST');

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value).toBeInstanceOf(GameNotFound);
      }
    });
  });

  describe('listGames', () => {
    it('should return paginated game list (happy path)', async () => {
      const game1 = createActiveGame();
      const game2 = createWaitingGame();
      jest.spyOn(repo, 'findMany').mockResolvedValue(right({ games: [game1, game2], total: 2 }));

      const result = await service.listGames();

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.items).toHaveLength(2);
        expect(result.value.total).toBe(2);
        expect(result.value.limit).toBe(20);
        expect(result.value.offset).toBe(0);
        expect(result.value.items[0].gameId).toBe(game1.roomId);
        expect(result.value.items[1].gameId).toBe(game2.roomId);
      }
    });

    it('should filter by status and respect limit/offset', async () => {
      const game = createActiveGame();
      jest.spyOn(repo, 'findMany').mockResolvedValue(right({ games: [game], total: 5 }));

      const result = await service.listGames(GameStatus.Active, 10, 5);

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.items).toHaveLength(1);
        expect(result.value.total).toBe(5);
        expect(result.value.limit).toBe(10);
        expect(result.value.offset).toBe(5);
      }
      expect(repo.findMany).toHaveBeenCalledWith(GameStatus.Active, 10, 5);
    });

    it('should use default params when not provided', async () => {
      jest.spyOn(repo, 'findMany').mockResolvedValue(right({ games: [], total: 0 }));

      await service.listGames();

      expect(repo.findMany).toHaveBeenCalledWith(undefined, 20, 0);
    });

    it('should fail when repository findMany fails', async () => {
      jest.spyOn(repo, 'findMany').mockResolvedValue(left(RepositoryError.create('DB error')));

      const result = await service.listGames();

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe('Invalid game status: DB error');
      }
    });
  });
});
