import { GameController } from './Game.controller';
import { IGameService } from 'src/application/service/IGameService';
import {
  GameError,
  GameNotFound,
  PlayerValidationError,
  RepositoryError,
} from 'src/shared/domainError';
import { left, right } from 'src/shared/either';
import { GameStatus, PlayerColor } from 'src/shared/enums';
import type { GameState, MoveRecord, PaginatedGames } from 'src/domain/interfaces/game.interfaces';
import {
  ConflictException,
  InternalServerErrorException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Response } from 'express';

function mockResponse(): Partial<Response> {
  return { status: jest.fn().mockReturnThis() };
}

function makeGameState(overrides?: Partial<GameState>): GameState {
  return {
    gameId: 'ABCD1234',
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    turn: PlayerColor.White,
    players: { white: 'WhitePlayer', black: 'BlackPlayer' },
    playersId: {
      white: '00000000-0000-4000-8000-000000000001',
      black: '00000000-0000-4000-8000-000000000002',
    },
    check: false,
    checkmate: false,
    stalemate: false,
    draw: false,
    gameOver: false,
    moveCount: 4,
    pendingDrawOffer: null,
    status: GameStatus.Active,
    createdAt: '2025-01-15T10:00:00.000Z',
    lastActivityAt: '2025-01-15T10:05:00.000Z',
    ...overrides,
  };
}

function makeHistory(): { moves: MoveRecord[]; pgn: string } {
  return {
    moves: [
      { san: 'e4', from: 'e2', to: 'e4', color: PlayerColor.White },
      { san: 'e5', from: 'e7', to: 'e5', color: PlayerColor.Black },
    ],
    pgn: '1. e4 e5',
  };
}

function makePaginatedGames(overrides?: Partial<PaginatedGames>): PaginatedGames {
  return { items: [makeGameState()], total: 1, limit: 20, offset: 0, ...overrides };
}

describe('GameController', () => {
  let controller: GameController;
  let service: jest.Mocked<IGameService>;

  beforeEach(() => {
    service = {
      createGame: jest.fn(),
      joinGame: jest.fn(),
      leaveGame: jest.fn(),
      makeMove: jest.fn(),
      offerDraw: jest.fn(),
      respondToDraw: jest.fn(),
      resign: jest.fn(),
      getGameState: jest.fn(),
      getGameHistory: jest.fn(),
      listGames: jest.fn(),
    };
    controller = new GameController(service);
  });

  describe('createGameRoom', () => {
    it('should create a game and return roomId and playerId (happy path)', async () => {
      const state = makeGameState();
      service.createGame.mockResolvedValue(right(state));
      const res = mockResponse() as Response;

      const result = await controller.createGameRoom(res, { whitePlayer: 'WhitePlayer' });

      expect(result).toEqual({
        roomId: 'ABCD1234',
        playerId: state.playersId.white,
      });
      expect(res.status).toHaveBeenCalledWith(201);
      expect(service.createGame).toHaveBeenCalledWith('WhitePlayer');
    });

    it('should throw 422 when player name is invalid', async () => {
      service.createGame.mockResolvedValue(
        left(PlayerValidationError.create('Player name must be at least 3 characters long')),
      );
      const res = mockResponse() as Response;

      await expect(controller.createGameRoom(res, { whitePlayer: 'ab' })).rejects.toThrow(
        UnprocessableEntityException,
      );
    });

    it('should throw 500 when repository fails', async () => {
      service.createGame.mockResolvedValue(left(RepositoryError.create('DB error')));
      const res = mockResponse() as Response;

      await expect(controller.createGameRoom(res, { whitePlayer: 'WhitePlayer' })).rejects.toThrow(
        InternalServerErrorException,
      );
    });

    it('should throw 500 on unknown error', async () => {
      service.createGame.mockResolvedValue(left({ errorMessage: 'unknown' } as any));
      const res = mockResponse() as Response;

      await expect(controller.createGameRoom(res, { whitePlayer: 'WhitePlayer' })).rejects.toThrow(
        InternalServerErrorException,
      );
    });
  });

  describe('joinGameRoom', () => {
    it('should join a game and return roomId and black playerId (happy path)', async () => {
      const state = makeGameState();
      service.joinGame.mockResolvedValue(right(state));
      const res = mockResponse() as Response;

      const result = await controller.joinGameRoom('ABCD1234', res, {
        blackPlayer: 'BlackPlayer',
      });

      expect(result).toEqual({
        roomId: 'ABCD1234',
        playerId: state.playersId.black,
      });
      expect(res.status).toHaveBeenCalledWith(201);
      expect(service.joinGame).toHaveBeenCalledWith('ABCD1234', 'BlackPlayer');
    });

    it('should throw 422 when black player name is invalid', async () => {
      service.joinGame.mockResolvedValue(
        left(PlayerValidationError.create('Player name must be at least 3 characters long')),
      );
      const res = mockResponse() as Response;

      await expect(controller.joinGameRoom('ABCD1234', res, { blackPlayer: 'ab' })).rejects.toThrow(
        UnprocessableEntityException,
      );
    });

    it('should throw 409 when game is full', async () => {
      service.joinGame.mockResolvedValue(
        left(GameError.create('Game is not waiting for an opponent')),
      );
      const res = mockResponse() as Response;

      await expect(
        controller.joinGameRoom('ABCD1234', res, { blackPlayer: 'BlackPlayer' }),
      ).rejects.toThrow(ConflictException);
    });

    it('should throw 404 when room is not found', async () => {
      service.joinGame.mockResolvedValue(left(GameNotFound.create('NONEXIST')));
      const res = mockResponse() as Response;

      await expect(
        controller.joinGameRoom('NONEXIST', res, { blackPlayer: 'BlackPlayer' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw 500 when repository fails', async () => {
      service.joinGame.mockResolvedValue(left(RepositoryError.create('DB error')));
      const res = mockResponse() as Response;

      await expect(
        controller.joinGameRoom('ABCD1234', res, { blackPlayer: 'BlackPlayer' }),
      ).rejects.toThrow(InternalServerErrorException);
    });

    it('should throw 500 on unknown error', async () => {
      service.joinGame.mockResolvedValue(left({ errorMessage: 'unknown' } as any));
      const res = mockResponse() as Response;

      await expect(
        controller.joinGameRoom('ABCD1234', res, { blackPlayer: 'BlackPlayer' }),
      ).rejects.toThrow(InternalServerErrorException);
    });
  });

  describe('leaveGameRoom', () => {
    it('should leave a game successfully (happy path)', async () => {
      service.leaveGame.mockResolvedValue(right(undefined));
      const res = mockResponse() as Response;

      const result = await controller.leaveGameRoom('ABCD1234', res, {
        playerId: '00000000-0000-4000-8000-000000000001',
      });

      expect(result).toEqual({ message: 'Successfully left the game' });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(service.leaveGame).toHaveBeenCalledWith(
        'ABCD1234',
        '00000000-0000-4000-8000-000000000001',
      );
    });

    it('should throw 404 when room is not found', async () => {
      service.leaveGame.mockResolvedValue(left(GameNotFound.create('NONEXIST')));
      const res = mockResponse() as Response;

      await expect(
        controller.leaveGameRoom('NONEXIST', res, {
          playerId: '00000000-0000-4000-8000-000000000001',
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw 409 when game cannot be left', async () => {
      service.leaveGame.mockResolvedValue(
        left(GameError.create('Only games waiting for an opponent can be left')),
      );
      const res = mockResponse() as Response;

      await expect(
        controller.leaveGameRoom('ABCD1234', res, {
          playerId: '00000000-0000-4000-8000-000000000001',
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('should throw 500 when repository fails', async () => {
      service.leaveGame.mockResolvedValue(left(RepositoryError.create('DB error')));
      const res = mockResponse() as Response;

      await expect(
        controller.leaveGameRoom('ABCD1234', res, {
          playerId: '00000000-0000-4000-8000-000000000001',
        }),
      ).rejects.toThrow(InternalServerErrorException);
    });

    it('should throw 500 on unknown error', async () => {
      service.leaveGame.mockResolvedValue(left({ errorMessage: 'unknown' } as any));
      const res = mockResponse() as Response;

      await expect(
        controller.leaveGameRoom('ABCD1234', res, {
          playerId: '00000000-0000-4000-8000-000000000001',
        }),
      ).rejects.toThrow(InternalServerErrorException);
    });
  });

  describe('getGameRoomState', () => {
    it('should return the game state (happy path)', async () => {
      const state = makeGameState();
      service.getGameState.mockResolvedValue(right(state));
      const res = mockResponse() as Response;

      const result = await controller.getGameRoomState('ABCD1234', res);

      expect(result).toEqual(state);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(service.getGameState).toHaveBeenCalledWith('ABCD1234');
    });

    it('should throw 404 when room is not found', async () => {
      service.getGameState.mockResolvedValue(left(GameNotFound.create('NONEXIST')));
      const res = mockResponse() as Response;

      await expect(controller.getGameRoomState('NONEXIST', res)).rejects.toThrow(NotFoundException);
    });

    it('should throw 500 when repository fails', async () => {
      service.getGameState.mockResolvedValue(left(RepositoryError.create('DB error')));
      const res = mockResponse() as Response;

      await expect(controller.getGameRoomState('ABCD1234', res)).rejects.toThrow(
        InternalServerErrorException,
      );
    });

    it('should throw 500 on unknown error', async () => {
      service.getGameState.mockResolvedValue(left({ errorMessage: 'unknown' } as any));
      const res = mockResponse() as Response;

      await expect(controller.getGameRoomState('ABCD1234', res)).rejects.toThrow(
        InternalServerErrorException,
      );
    });
  });

  describe('getGameRoomHistory', () => {
    it('should return the game history (happy path)', async () => {
      const history = makeHistory();
      service.getGameHistory.mockResolvedValue(right(history));
      const res = mockResponse() as Response;

      const result = await controller.getGameRoomHistory('ABCD1234', res);

      expect(result).toEqual(history);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(service.getGameHistory).toHaveBeenCalledWith('ABCD1234');
    });

    it('should throw 404 when room is not found', async () => {
      service.getGameHistory.mockResolvedValue(left(GameNotFound.create('NONEXIST')));
      const res = mockResponse() as Response;

      await expect(controller.getGameRoomHistory('NONEXIST', res)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw 500 when repository fails', async () => {
      service.getGameHistory.mockResolvedValue(left(RepositoryError.create('DB error')));
      const res = mockResponse() as Response;

      await expect(controller.getGameRoomHistory('ABCD1234', res)).rejects.toThrow(
        InternalServerErrorException,
      );
    });

    it('should throw 500 on unknown error', async () => {
      service.getGameHistory.mockResolvedValue(left({ errorMessage: 'unknown' } as any));
      const res = mockResponse() as Response;

      await expect(controller.getGameRoomHistory('ABCD1234', res)).rejects.toThrow(
        InternalServerErrorException,
      );
    });
  });

  describe('getGameRoomList', () => {
    it('should return paginated game list (happy path)', async () => {
      const paginated = makePaginatedGames();
      service.listGames.mockResolvedValue(right(paginated));
      const res = mockResponse() as Response;

      const result = await controller.getGameRoomList(res, {
        status: 'active' as any,
        limit: 10,
        offset: 0,
      });

      expect(result).toEqual(paginated);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(service.listGames).toHaveBeenCalledWith('active', 10, 0);
    });

    it('should use default params when query is empty', async () => {
      const paginated = makePaginatedGames();
      service.listGames.mockResolvedValue(right(paginated));
      const res = mockResponse() as Response;

      await controller.getGameRoomList(res, {});

      expect(service.listGames).toHaveBeenCalledWith(undefined, 20, 0);
    });

    it('should handle string query params by converting to numbers', async () => {
      const paginated = makePaginatedGames();
      service.listGames.mockResolvedValue(right(paginated));
      const res = mockResponse() as Response;

      await controller.getGameRoomList(res, {
        limit: '5' as any,
        offset: '10' as any,
      });

      expect(service.listGames).toHaveBeenCalledWith(undefined, 5, 10);
    });

    it('should throw 500 when repository fails', async () => {
      service.listGames.mockResolvedValue(left(RepositoryError.create('DB error')));
      const res = mockResponse() as Response;

      await expect(controller.getGameRoomList(res, {} as any)).rejects.toThrow(
        InternalServerErrorException,
      );
    });

    it('should throw 500 on unknown error', async () => {
      service.listGames.mockResolvedValue(left({ errorMessage: 'unknown' } as any));
      const res = mockResponse() as Response;

      await expect(controller.getGameRoomList(res, {} as any)).rejects.toThrow(
        InternalServerErrorException,
      );
    });
  });
});
