import { GameRoomGateway } from './GameRoom.gateway';
import { IGameService } from 'src/application/service/IGameService';
import {
  GameError,
  GameNotFound,
  InvalidGameStatus,
  PlayerValidationError,
  RepositoryError,
} from 'src/shared/domainError';
import { left, right } from 'src/shared/either';
import { GameStatus, PlayerColor } from 'src/shared/enums';
import type { GameState, MoveResult } from 'src/domain/interfaces/game.interfaces';
import { WS } from '@3dchess/shared';

const WHITE_ID = '00000000-0000-4000-8000-000000000001';
const BLACK_ID = '00000000-0000-4000-8000-000000000002';
const ROOM_ID = 'ABCD1234';

function makeGameState(overrides?: Partial<GameState>): GameState {
  return {
    gameId: ROOM_ID,
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    turn: PlayerColor.White,
    players: { white: 'WhitePlayer', black: 'BlackPlayer' },
    playersId: { white: WHITE_ID, black: BLACK_ID },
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

function makeMoveResult(overrides?: Partial<MoveResult>): MoveResult {
  return {
    san: 'e4',
    from: 'e2',
    to: 'e4',
    color: PlayerColor.White,
    fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1',
    turn: PlayerColor.Black,
    check: false,
    checkmate: false,
    stalemate: false,
    draw: false,
    gameOver: false,
    ...overrides,
  };
}

type MockSocket = {
  id: string;
  data: Record<string, unknown>;
  emit: jest.Mock;
  join: jest.Mock;
  to: jest.Mock;
};

function mockSocket(overrides?: Partial<MockSocket>): MockSocket {
  return {
    id: 'socket-123',
    data: {},
    emit: jest.fn(),
    join: jest.fn().mockResolvedValue(undefined),
    to: jest.fn().mockReturnValue({ emit: jest.fn() }),
    ...overrides,
  };
}

function mockRemoteSocket(playerId: string, socketId = 'remote-1') {
  return { id: socketId, data: { playerId } };
}

describe('GameRoomGateway', () => {
  let gateway: GameRoomGateway;
  let service: jest.Mocked<IGameService>;
  let mockServer: {
    in: jest.Mock;
    to: jest.Mock;
  };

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

    mockServer = {
      in: jest.fn().mockReturnValue({ fetchSockets: jest.fn() }),
      to: jest.fn().mockReturnValue({ emit: jest.fn() }),
    };

    gateway = new GameRoomGateway(service);
    (gateway as any).server = mockServer;
  });

  // ---------------------------------------------------------------------------
  // handleConnection
  // ---------------------------------------------------------------------------
  describe('handleConnection', () => {
    it('should log the connection', () => {
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
      const client = mockSocket();

      gateway.handleConnection(client as any);

      expect(consoleSpy).toHaveBeenCalledWith(`Player connected: ${client.id}`);
      consoleSpy.mockRestore();
    });
  });

  // ---------------------------------------------------------------------------
  // handleDisconnect
  // ---------------------------------------------------------------------------
  describe('handleDisconnect', () => {
    it('should log disconnection and emit RoomPlayerDisconnect when roomId and playerId are set', () => {
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
      const toEmit = jest.fn();
      const client = mockSocket({
        data: { roomId: ROOM_ID, playerId: WHITE_ID },
        to: jest.fn().mockReturnValue({ emit: toEmit }),
      });

      gateway.handleDisconnect(client as any);

      expect(consoleSpy).toHaveBeenCalledWith(`Player disconnected: ${client.id}`);
      expect(client.to).toHaveBeenCalledWith(ROOM_ID);
      expect(toEmit).toHaveBeenCalledWith(WS.RoomPlayerDisconnect, { playerId: WHITE_ID });
      consoleSpy.mockRestore();
    });

    it('should not emit when roomId or playerId is missing', () => {
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
      const client = mockSocket({ data: {} });

      gateway.handleDisconnect(client as any);

      expect(client.to).not.toHaveBeenCalled();
      consoleSpy.mockRestore();
    });

    it('should not emit when only roomId is set', () => {
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
      const client = mockSocket({ data: { roomId: ROOM_ID } });

      gateway.handleDisconnect(client as any);

      expect(client.to).not.toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });

  // ---------------------------------------------------------------------------
  // handleJoinRoom
  // ---------------------------------------------------------------------------
  describe('handleJoinRoom', () => {
    it('should emit RoomError when game is not found', async () => {
      service.getGameState.mockResolvedValue(left(GameNotFound.create(ROOM_ID)));
      const client = mockSocket();

      await gateway.handleJoinRoom(client as any, { roomId: ROOM_ID, playerId: WHITE_ID });

      expect(client.emit).toHaveBeenCalledWith(WS.RoomError, {
        message: expect.stringContaining('not found'),
      });
    });

    it('should emit RoomError when service returns a RepositoryError', async () => {
      service.getGameState.mockResolvedValue(left(RepositoryError.create('DB error')));
      const client = mockSocket();

      await gateway.handleJoinRoom(client as any, { roomId: ROOM_ID, playerId: WHITE_ID });

      expect(client.emit).toHaveBeenCalledWith(WS.RoomError, {
        message: 'Game room cannot be joined, try again!',
      });
    });

    it('should emit RoomError when playerId does not match white or black', async () => {
      const state = makeGameState();
      service.getGameState.mockResolvedValue(right(state));
      const client = mockSocket();

      await gateway.handleJoinRoom(client as any, { roomId: ROOM_ID, playerId: 'UNKNOWN' });

      expect(client.emit).toHaveBeenCalledWith(WS.RoomError, {
        message: `Not a player of room: ${ROOM_ID}`,
      });
    });

    it('should emit RoomError when the same player is already in the room', async () => {
      const state = makeGameState();
      service.getGameState.mockResolvedValue(right(state));

      const fetchSockets = jest
        .fn()
        .mockResolvedValue([mockRemoteSocket(WHITE_ID, 'existing-socket')]);
      mockServer.in.mockReturnValue({ fetchSockets });

      const client = mockSocket();

      await gateway.handleJoinRoom(client as any, { roomId: ROOM_ID, playerId: WHITE_ID });

      expect(client.emit).toHaveBeenCalledWith(WS.RoomError, {
        message: 'You are already in this room.',
      });
    });

    it('should emit RoomWaiting when the first player joins (room empty)', async () => {
      const state = makeGameState();
      service.getGameState.mockResolvedValue(right(state));

      const fetchSockets = jest.fn().mockResolvedValue([]);
      mockServer.in.mockReturnValue({ fetchSockets });

      const client = mockSocket();

      await gateway.handleJoinRoom(client as any, { roomId: ROOM_ID, playerId: WHITE_ID });

      expect(client.data.playerId).toBe(WHITE_ID);
      expect(client.data.roomId).toBe(ROOM_ID);
      expect(client.join).toHaveBeenCalledWith(ROOM_ID);
      expect(client.emit).toHaveBeenCalledWith(WS.RoomWaiting, state);
      expect(mockServer.to).not.toHaveBeenCalledWith(ROOM_ID);
    });

    it('should broadcast RoomReady when the second player joins (one socket in room)', async () => {
      const state = makeGameState();
      service.getGameState.mockResolvedValue(right(state));

      const fetchSockets = jest
        .fn()
        .mockResolvedValue([mockRemoteSocket(WHITE_ID, 'white-socket')]);
      mockServer.in.mockReturnValue({ fetchSockets });

      const toEmit = jest.fn();
      mockServer.to.mockReturnValue({ emit: toEmit });

      const client = mockSocket();

      await gateway.handleJoinRoom(client as any, { roomId: ROOM_ID, playerId: BLACK_ID });

      expect(client.data.playerId).toBe(BLACK_ID);
      expect(client.data.roomId).toBe(ROOM_ID);
      expect(client.join).toHaveBeenCalledWith(ROOM_ID);
      expect(mockServer.to).toHaveBeenCalledWith(ROOM_ID);
      expect(toEmit).toHaveBeenCalledWith(WS.RoomReady, state);
    });

    it('should broadcast RoomReady when the second player joins using server broadcast', async () => {
      const state = makeGameState();
      service.getGameState.mockResolvedValue(right(state));

      const fetchSockets = jest
        .fn()
        .mockResolvedValue([mockRemoteSocket(WHITE_ID, 'white-socket')]);
      mockServer.in.mockReturnValue({ fetchSockets });

      const broadcastEmit = jest.fn();
      mockServer.to.mockReturnValue({ emit: broadcastEmit });

      const client = mockSocket();

      await gateway.handleJoinRoom(client as any, { roomId: ROOM_ID, playerId: BLACK_ID });

      expect(broadcastEmit).toHaveBeenCalledWith(WS.RoomReady, state);
    });

    it('should join as black player', async () => {
      const state = makeGameState();
      service.getGameState.mockResolvedValue(right(state));

      const fetchSockets = jest.fn().mockResolvedValue([]);
      mockServer.in.mockReturnValue({ fetchSockets });

      const client = mockSocket();

      await gateway.handleJoinRoom(client as any, { roomId: ROOM_ID, playerId: BLACK_ID });

      expect(client.emit).toHaveBeenCalledWith(WS.RoomWaiting, state);
    });
  });

  // ---------------------------------------------------------------------------
  // handleMakeMove
  // ---------------------------------------------------------------------------
  describe('handleMakeMove', () => {
    it('should broadcast RoomMove when move is valid', async () => {
      const moveResult = makeMoveResult();
      service.makeMove.mockResolvedValue(right(moveResult));

      const broadcastEmit = jest.fn();
      mockServer.to.mockReturnValue({ emit: broadcastEmit });

      const client = mockSocket();

      await gateway.handleMakeMove(client as any, {
        roomId: ROOM_ID,
        playerId: WHITE_ID,
        from: 'e2',
        to: 'e4',
      });

      expect(service.makeMove).toHaveBeenCalledWith(ROOM_ID, WHITE_ID, 'e2', 'e4', undefined);
      expect(mockServer.to).toHaveBeenCalledWith(ROOM_ID);
      expect(broadcastEmit).toHaveBeenCalledWith(WS.RoomMove, moveResult);
    });

    it('should call makeMove with from/to coordinates', async () => {
      const moveResult = makeMoveResult({ san: 'e8=Q', from: 'e7', to: 'e8' });
      service.makeMove.mockResolvedValue(right(moveResult));

      const broadcastEmit = jest.fn();
      mockServer.to.mockReturnValue({ emit: broadcastEmit });

      const client = mockSocket();

      await gateway.handleMakeMove(client as any, {
        roomId: ROOM_ID,
        playerId: WHITE_ID,
        from: 'e7',
        to: 'e8',
        promotion: 'q',
      });

      expect(service.makeMove).toHaveBeenCalledWith(ROOM_ID, WHITE_ID, 'e7', 'e8', 'q');
    });

    it('should emit RoomError when move is invalid (GameError)', async () => {
      service.makeMove.mockResolvedValue(left(GameError.create('Illegal move')));
      const client = mockSocket();

      await gateway.handleMakeMove(client as any, {
        roomId: ROOM_ID,
        playerId: WHITE_ID,
        from: 'e2',
        to: 'e5',
      });

      expect(client.emit).toHaveBeenCalledWith(WS.RoomError, {
        message: 'Illegal move',
      });
    });

    it('should emit RoomError when game is not found', async () => {
      service.makeMove.mockResolvedValue(left(GameNotFound.create(ROOM_ID)));
      const client = mockSocket();

      await gateway.handleMakeMove(client as any, {
        roomId: ROOM_ID,
        playerId: WHITE_ID,
        from: 'e2',
        to: 'e4',
      });

      expect(client.emit).toHaveBeenCalledWith(WS.RoomError, {
        message: expect.stringContaining('not found'),
      });
    });

    it('should emit RoomError with fallback when repository fails', async () => {
      service.makeMove.mockResolvedValue(left(RepositoryError.create('DB down')));
      const client = mockSocket();

      await gateway.handleMakeMove(client as any, {
        roomId: ROOM_ID,
        playerId: WHITE_ID,
        from: 'e2',
        to: 'e4',
      });

      expect(client.emit).toHaveBeenCalledWith(WS.RoomError, {
        message: 'Move cannot be executed, try again!',
      });
    });

    it('should emit RoomError when player validation fails', async () => {
      service.makeMove.mockResolvedValue(left(PlayerValidationError.create('Not your turn')));
      const client = mockSocket();

      await gateway.handleMakeMove(client as any, {
        roomId: ROOM_ID,
        playerId: WHITE_ID,
        from: 'e2',
        to: 'e4',
      });

      expect(client.emit).toHaveBeenCalledWith(WS.RoomError, {
        message: 'Not your turn',
      });
    });
  });

  // ---------------------------------------------------------------------------
  // handleDrawOffer
  // ---------------------------------------------------------------------------
  describe('handleDrawOffer', () => {
    const drawOfferedAt = Date.now();

    function makeDrawOfferState(): GameState {
      return makeGameState({
        pendingDrawOffer: { offeredBy: WHITE_ID, offeredAt: drawOfferedAt },
      });
    }

    it('should send draw offer to the rival socket', async () => {
      const state = makeDrawOfferState();
      service.offerDraw.mockResolvedValue(right(state));

      const rivalEmit = jest.fn();
      const fetchSockets = jest
        .fn()
        .mockResolvedValue([
          mockRemoteSocket(WHITE_ID, 'white-socket'),
          { id: 'black-socket', data: { playerId: BLACK_ID }, emit: rivalEmit },
        ]);
      mockServer.in.mockReturnValue({ fetchSockets });

      const client = mockSocket();

      await gateway.handleDrawOffer(client as any, {
        roomId: ROOM_ID,
        playerId: WHITE_ID,
      });

      expect(service.offerDraw).toHaveBeenCalledWith(ROOM_ID, WHITE_ID);
      expect(rivalEmit).toHaveBeenCalledWith(WS.RoomDrawOffer, {
        roomId: ROOM_ID,
        offeredBy: WHITE_ID,
        offeredAt: drawOfferedAt,
      });
    });

    it('should not send draw offer when rival is not found', async () => {
      const state = makeDrawOfferState();
      service.offerDraw.mockResolvedValue(right(state));

      const fetchSockets = jest
        .fn()
        .mockResolvedValue([mockRemoteSocket(WHITE_ID, 'white-socket')]);
      mockServer.in.mockReturnValue({ fetchSockets });

      const client = mockSocket();

      await gateway.handleDrawOffer(client as any, {
        roomId: ROOM_ID,
        playerId: WHITE_ID,
      });

      expect(client.emit).not.toHaveBeenCalled();
    });

    it('should emit RoomError when draw offer fails', async () => {
      service.offerDraw.mockResolvedValue(left(GameError.create('Cannot offer draw right now')));
      const client = mockSocket();

      await gateway.handleDrawOffer(client as any, {
        roomId: ROOM_ID,
        playerId: WHITE_ID,
      });

      expect(client.emit).toHaveBeenCalledWith(WS.RoomError, {
        message: 'Cannot offer draw right now',
      });
    });

    it('should emit RoomError with fallback when service returns a RepositoryError', async () => {
      service.offerDraw.mockResolvedValue(left(RepositoryError.create('DB error')));
      const client = mockSocket();

      await gateway.handleDrawOffer(client as any, {
        roomId: ROOM_ID,
        playerId: WHITE_ID,
      });

      expect(client.emit).toHaveBeenCalledWith(WS.RoomError, {
        message: 'Draw offer cannot be executed, try again!',
      });
    });

    it('should emit RoomError when game is not found', async () => {
      service.offerDraw.mockResolvedValue(left(GameNotFound.create(ROOM_ID)));
      const client = mockSocket();

      await gateway.handleDrawOffer(client as any, {
        roomId: ROOM_ID,
        playerId: WHITE_ID,
      });

      expect(client.emit).toHaveBeenCalledWith(WS.RoomError, {
        message: expect.stringContaining('not found'),
      });
    });
  });

  // ---------------------------------------------------------------------------
  // handleDrawResponse
  // ---------------------------------------------------------------------------
  describe('handleDrawResponse', () => {
    it('should broadcast RoomDrawResponse when draw is accepted', async () => {
      const state = makeGameState();
      service.respondToDraw.mockResolvedValue(right(state));

      const broadcastEmit = jest.fn();
      mockServer.to.mockReturnValue({ emit: broadcastEmit });

      const client = mockSocket();

      await gateway.handleDrawResponse(client as any, {
        roomId: ROOM_ID,
        playerId: BLACK_ID,
        accept: true,
      });

      expect(service.respondToDraw).toHaveBeenCalledWith(ROOM_ID, BLACK_ID, true);
      expect(mockServer.to).toHaveBeenCalledWith(ROOM_ID);
      expect(broadcastEmit).toHaveBeenCalledWith(WS.RoomDrawResponse, state);
    });

    it('should broadcast RoomDrawResponse when draw is declined', async () => {
      const state = makeGameState();
      service.respondToDraw.mockResolvedValue(right(state));

      const broadcastEmit = jest.fn();
      mockServer.to.mockReturnValue({ emit: broadcastEmit });

      const client = mockSocket();

      await gateway.handleDrawResponse(client as any, {
        roomId: ROOM_ID,
        playerId: BLACK_ID,
        accept: false,
      });

      expect(service.respondToDraw).toHaveBeenCalledWith(ROOM_ID, BLACK_ID, false);
      expect(broadcastEmit).toHaveBeenCalledWith(WS.RoomDrawResponse, state);
    });

    it('should emit RoomError when draw response fails (InvalidGameStatus)', async () => {
      service.respondToDraw.mockResolvedValue(left(InvalidGameStatus.create('finished')));
      const client = mockSocket();

      await gateway.handleDrawResponse(client as any, {
        roomId: ROOM_ID,
        playerId: BLACK_ID,
        accept: true,
      });

      expect(client.emit).toHaveBeenCalledWith(WS.RoomError, {
        message: 'Invalid game status: finished',
      });
    });

    it('should emit RoomError with fallback when repository fails', async () => {
      service.respondToDraw.mockResolvedValue(left(RepositoryError.create('DB error')));
      const client = mockSocket();

      await gateway.handleDrawResponse(client as any, {
        roomId: ROOM_ID,
        playerId: BLACK_ID,
        accept: true,
      });

      expect(client.emit).toHaveBeenCalledWith(WS.RoomError, {
        message: 'Draw offer cannot be executed, try again!',
      });
    });

    it('should emit RoomError when game is not found', async () => {
      service.respondToDraw.mockResolvedValue(left(GameNotFound.create(ROOM_ID)));
      const client = mockSocket();

      await gateway.handleDrawResponse(client as any, {
        roomId: ROOM_ID,
        playerId: BLACK_ID,
        accept: true,
      });

      expect(client.emit).toHaveBeenCalledWith(WS.RoomError, {
        message: expect.stringContaining('not found'),
      });
    });
  });

  // ---------------------------------------------------------------------------
  // handlePlayerResign
  // ---------------------------------------------------------------------------
  describe('handlePlayerResign', () => {
    it('should broadcast RoomResignGame when player resigns', async () => {
      const state = makeGameState({
        status: GameStatus.Finished,
        gameOver: true,
      });
      service.resign.mockResolvedValue(right(state));

      const broadcastEmit = jest.fn();
      mockServer.to.mockReturnValue({ emit: broadcastEmit });

      const client = mockSocket();

      await gateway.handlePlayerResign(client as any, {
        roomId: ROOM_ID,
        playerId: WHITE_ID,
      });

      expect(service.resign).toHaveBeenCalledWith(ROOM_ID, WHITE_ID);
      expect(mockServer.to).toHaveBeenCalledWith(ROOM_ID);
      expect(broadcastEmit).toHaveBeenCalledWith(WS.RoomResignGame, state);
    });

    it('should emit RoomError when resign fails (GameError)', async () => {
      service.resign.mockResolvedValue(left(GameError.create('Game is already over')));
      const client = mockSocket();

      await gateway.handlePlayerResign(client as any, {
        roomId: ROOM_ID,
        playerId: WHITE_ID,
      });

      expect(client.emit).toHaveBeenCalledWith(WS.RoomError, {
        message: 'Game is already over',
      });
    });

    it('should emit RoomError with fallback when repository fails', async () => {
      service.resign.mockResolvedValue(left(RepositoryError.create('DB error')));
      const client = mockSocket();

      await gateway.handlePlayerResign(client as any, {
        roomId: ROOM_ID,
        playerId: WHITE_ID,
      });

      expect(client.emit).toHaveBeenCalledWith(WS.RoomError, {
        message: 'Cannot be resigned, try again!',
      });
    });

    it('should emit RoomError when game is not found', async () => {
      service.resign.mockResolvedValue(left(GameNotFound.create(ROOM_ID)));
      const client = mockSocket();

      await gateway.handlePlayerResign(client as any, {
        roomId: ROOM_ID,
        playerId: WHITE_ID,
      });

      expect(client.emit).toHaveBeenCalledWith(WS.RoomError, {
        message: expect.stringContaining('not found'),
      });
    });
  });

  // ---------------------------------------------------------------------------
  // handleGetGameState
  // ---------------------------------------------------------------------------
  describe('handleGetGameState', () => {
    it('should emit RoomGameStateResponse with game state', async () => {
      const state = makeGameState();
      service.getGameState.mockResolvedValue(right(state));
      const client = mockSocket();

      await gateway.handleGetGameState(client as any, { roomId: ROOM_ID });

      expect(service.getGameState).toHaveBeenCalledWith(ROOM_ID);
      expect(client.emit).toHaveBeenCalledWith(WS.RoomGameStateResponse, state);
    });

    it('should emit RoomError when game is not found', async () => {
      service.getGameState.mockResolvedValue(left(GameNotFound.create(ROOM_ID)));
      const client = mockSocket();

      await gateway.handleGetGameState(client as any, { roomId: ROOM_ID });

      expect(client.emit).toHaveBeenCalledWith(WS.RoomError, {
        message: expect.stringContaining('not found'),
      });
    });

    it('should emit RoomError with fallback when repository fails', async () => {
      service.getGameState.mockResolvedValue(left(RepositoryError.create('DB error')));
      const client = mockSocket();

      await gateway.handleGetGameState(client as any, { roomId: ROOM_ID });

      expect(client.emit).toHaveBeenCalledWith(WS.RoomError, {
        message: 'Unable to retrieve game state, try again!',
      });
    });

    it('should emit RoomError when invalid game status', async () => {
      service.getGameState.mockResolvedValue(left(InvalidGameStatus.create('finished')));
      const client = mockSocket();

      await gateway.handleGetGameState(client as any, { roomId: ROOM_ID });

      expect(client.emit).toHaveBeenCalledWith(WS.RoomError, {
        message: 'Invalid game status: finished',
      });
    });
  });
});
