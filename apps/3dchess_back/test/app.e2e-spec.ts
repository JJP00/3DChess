import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { io, Socket } from 'socket.io-client';
import { AppModule } from './../src/app.module';
import { WS } from '@3dchess/shared';
import { PlayerColor } from '@3dchess/shared';

const WS_NAMESPACE = 'games';

describe('3D Chess API (e2e)', () => {
  let app: INestApplication;
  let baseUrl: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    await app.listen(0);
    baseUrl = await app.getUrl();
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer()).get('/').expect(200).expect('Hello from 3D Chess API!');
  });

  // ─────────────────────────────────────────────────────────────────────────
  // REST Endpoints
  // ─────────────────────────────────────────────────────────────────────────
  describe('REST /games', () => {
    let roomId: string;
    let whitePlayerId: string;
    let blackPlayerId: string;

    describe('POST /games — create game', () => {
      it('should create a new game room and return roomId + playerId', async () => {
        const res = await request(app.getHttpServer())
          .post('/games')
          .send({ playerName: 'Alice' })
          .expect(201);

        expect(res.body).toMatchObject({
          roomId: expect.any(String),
          playerId: expect.any(String),
        });
        expect(res.body.roomId).toHaveLength(8);
        roomId = res.body.roomId;
        whitePlayerId = res.body.playerId;
      });

      it('should return 422 for a player name shorter than 3 characters', async () => {
        const res = await request(app.getHttpServer())
          .post('/games')
          .send({ playerName: 'ab' })
          .expect(422);

        expect(res.body.message).toBeDefined();
      });

      it('should return 422 for a player name with invalid characters', async () => {
        const res = await request(app.getHttpServer())
          .post('/games')
          .send({ playerName: 'Player@Name!' })
          .expect(422);

        expect(res.body.message).toBeDefined();
      });

      it('should return 422 for a reserved player name', async () => {
        const res = await request(app.getHttpServer())
          .post('/games')
          .send({ playerName: 'admin' })
          .expect(422);

        expect(res.body.message).toBeDefined();
      });
    });

    describe('POST /games/:roomId/join — join game', () => {
      it('should join an existing waiting game and return roomId + black playerId', async () => {
        const res = await request(app.getHttpServer())
          .post(`/games/${roomId}/join`)
          .send({ playerName: 'Bob' })
          .expect(201);

        expect(res.body).toMatchObject({
          roomId,
          playerId: expect.any(String),
        });
        expect(res.body.playerId).not.toBe(whitePlayerId);
        blackPlayerId = res.body.playerId;
      });

      it('should return 404 when joining a non-existent room', async () => {
        const res = await request(app.getHttpServer())
          .post('/games/NONEXIST/join')
          .send({ playerName: 'Charlie' })
          .expect(404);

        expect(res.body.message).toBeDefined();
      });

      it('should return 409 when joining a game that is already full', async () => {
        const res = await request(app.getHttpServer())
          .post(`/games/${roomId}/join`)
          .send({ playerName: 'Dave' })
          .expect(409);

        expect(res.body.message).toBeDefined();
      });

      it('should return 422 for an invalid black player name', async () => {
        const createRes = await request(app.getHttpServer())
          .post('/games')
          .send({ playerName: 'Eve' })
          .expect(201);

        const res = await request(app.getHttpServer())
          .post(`/games/${createRes.body.roomId}/join`)
          .send({ playerName: 'x' })
          .expect(422);

        expect(res.body.message).toBeDefined();
      });
    });

    describe('POST /games/:roomId/leave — leave game', () => {
      it('should leave a waiting game successfully', async () => {
        const createRes = await request(app.getHttpServer())
          .post('/games')
          .send({ playerName: 'Frank' })
          .expect(201);

        const leaveRoomId = createRes.body.roomId;
        const leavePlayerId = createRes.body.playerId;

        const res = await request(app.getHttpServer())
          .post(`/games/${leaveRoomId}/leave`)
          .send({ playerId: leavePlayerId })
          .expect(200);

        expect(res.body).toEqual({ message: 'Successfully left the game' });
      });

      it('should return 404 when leaving a non-existent room', async () => {
        const res = await request(app.getHttpServer())
          .post('/games/NONEXIST/leave')
          .send({ playerId: '00000000-0000-4000-8000-000000000001' })
          .expect(404);

        expect(res.body.message).toBeDefined();
      });

      it('should return 409 when leaving an active game', async () => {
        const res = await request(app.getHttpServer())
          .post(`/games/${roomId}/leave`)
          .send({ playerId: whitePlayerId })
          .expect(409);

        expect(res.body.message).toBeDefined();
      });
    });

    describe('GET /games/:roomId — get game state', () => {
      it('should return full game state for a valid room', async () => {
        const res = await request(app.getHttpServer()).get(`/games/${roomId}`).expect(200);

        expect(res.body).toMatchObject({
          gameId: roomId,
          fen: expect.any(String),
          turn: expect.any(String),
          players: { white: 'Alice', black: 'Bob' },
          playersId: { white: whitePlayerId, black: blackPlayerId },
          check: false,
          checkmate: false,
          stalemate: false,
          draw: false,
          gameOver: false,
          moveCount: expect.any(Number),
          pendingDrawOffer: null,
          status: 'active',
          createdAt: expect.any(String),
          lastActivityAt: expect.any(String),
        });
      });

      it('should return 404 for a non-existent room', async () => {
        const res = await request(app.getHttpServer()).get('/games/NONEXIST').expect(404);

        expect(res.body.message).toBeDefined();
      });
    });

    describe('GET /games/:roomId/history — get game history', () => {
      it('should return move history and PGN for a valid room', async () => {
        const res = await request(app.getHttpServer()).get(`/games/${roomId}/history`).expect(200);

        expect(res.body).toMatchObject({
          moves: expect.any(Array),
          pgn: expect.any(String),
        });
      });

      it('should return 404 for a non-existent room', async () => {
        const res = await request(app.getHttpServer()).get('/games/NONEXIST/history').expect(404);

        expect(res.body.message).toBeDefined();
      });
    });

    describe('GET /games — list games', () => {
      it('should return a paginated list of games', async () => {
        const res = await request(app.getHttpServer()).get('/games').expect(200);

        expect(res.body).toMatchObject({
          items: expect.any(Array),
          total: expect.any(Number),
          limit: expect.any(Number),
          offset: expect.any(Number),
        });
        expect(res.body.items.length).toBeGreaterThan(0);
      });

      it('should filter games by status', async () => {
        const res = await request(app.getHttpServer()).get('/games?status=active').expect(200);

        for (const game of res.body.items) {
          expect(game.status).toBe('active');
        }
      });

      it('should support limit and offset pagination', async () => {
        const res = await request(app.getHttpServer()).get('/games?limit=1&offset=0').expect(200);

        expect(res.body.items.length).toBeLessThanOrEqual(1);
        expect(res.body.limit).toBe(1);
        expect(res.body.offset).toBe(0);
      });
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // WebSocket Gateway
  // ─────────────────────────────────────────────────────────────────────────
  describe('WebSocket /games', () => {
    let roomId: string;
    let whitePlayerId: string;
    let blackPlayerId: string;
    let whiteSocket: Socket;
    let blackSocket: Socket;

    beforeEach(async () => {
      const createRes = await request(app.getHttpServer())
        .post('/games')
        .send({ playerName: 'WsAlice' })
        .expect(201);

      roomId = createRes.body.roomId;
      whitePlayerId = createRes.body.playerId;

      const joinRes = await request(app.getHttpServer())
        .post(`/games/${roomId}/join`)
        .send({ playerName: 'WsBob' })
        .expect(201);

      blackPlayerId = joinRes.body.playerId;
    });

    afterEach(() => {
      if (whiteSocket?.connected) whiteSocket.close();
      if (blackSocket?.connected) blackSocket.close();
    });

    function connectWs(playerId: string): Socket {
      const socket = io(`${baseUrl}/${WS_NAMESPACE}`, {
        transports: ['websocket'],
        forceNew: true,
        reconnection: false,
      });
      (socket as any).data = { playerId };
      return socket;
    }

    function waitForEvent<T = unknown>(
      socket: Socket,
      event: string,
      timeoutMs = 3000,
    ): Promise<T> {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error(`Timeout waiting for event: ${event}`)),
          timeoutMs,
        );
        socket.once(event, (payload: T) => {
          clearTimeout(timer);
          resolve(payload);
        });
      });
    }

    describe('client:joinRoom', () => {
      it('first player joining should receive room:waiting', async () => {
        whiteSocket = connectWs(whitePlayerId);
        await waitForEvent(whiteSocket, 'connect');

        const waiting = waitForEvent(whiteSocket, WS.RoomWaiting);
        whiteSocket.emit(WS.JoinRoom, { roomId, playerId: whitePlayerId });
        const state = (await waiting) as Record<string, unknown>;

        expect(state.gameId).toBe(roomId);
        expect(state.status).toBe('active');
      });

      it('second player joining should broadcast room:ready', async () => {
        whiteSocket = connectWs(whitePlayerId);
        await waitForEvent(whiteSocket, 'connect');

        const waitingPromise = waitForEvent(whiteSocket, WS.RoomWaiting);
        whiteSocket.emit(WS.JoinRoom, { roomId, playerId: whitePlayerId });
        await waitingPromise;

        blackSocket = connectWs(blackPlayerId);
        await waitForEvent(blackSocket, 'connect');

        const readyPromise = waitForEvent(blackSocket, WS.RoomReady);
        blackSocket.emit(WS.JoinRoom, { roomId, playerId: blackPlayerId });
        const state = (await readyPromise) as Record<string, unknown>;

        expect(state.gameId).toBe(roomId);
        expect(state.status).toBe('active');
      });

      it('should receive room:error when playerId is not a game participant', async () => {
        whiteSocket = connectWs(whitePlayerId);
        await waitForEvent(whiteSocket, 'connect');

        const errorPromise = waitForEvent<{ message: string }>(whiteSocket, WS.RoomError);
        whiteSocket.emit(WS.JoinRoom, { roomId, playerId: '00000000-0000-4000-8000-ffffffffffff' });
        const error = await errorPromise;

        expect(error.message).toContain('Not a player');
      });

      it('should receive room:error when room does not exist', async () => {
        whiteSocket = connectWs(whitePlayerId);
        await waitForEvent(whiteSocket, 'connect');

        const errorPromise = waitForEvent<{ message: string }>(whiteSocket, WS.RoomError);
        whiteSocket.emit(WS.JoinRoom, { roomId: 'NONEXIST', playerId: whitePlayerId });
        const error = await errorPromise;

        expect(error.message).toBeDefined();
      });

      it('should receive room:error when same player tries to join twice', async () => {
        whiteSocket = connectWs(whitePlayerId);
        await waitForEvent(whiteSocket, 'connect');

        const waitingPromise = waitForEvent(whiteSocket, WS.RoomWaiting);
        whiteSocket.emit(WS.JoinRoom, { roomId, playerId: whitePlayerId });
        await waitingPromise;

        const secondSocket = connectWs(whitePlayerId);
        await waitForEvent(secondSocket, 'connect');

        const errorPromise = waitForEvent<{ message: string }>(secondSocket, WS.RoomError);
        secondSocket.emit(WS.JoinRoom, { roomId, playerId: whitePlayerId });
        const error = await errorPromise;

        expect(error.message).toContain('already in this room');
        secondSocket.close();
      });
    });

    describe('client:makeMove', () => {
      beforeEach(async () => {
        whiteSocket = connectWs(whitePlayerId);
        blackSocket = connectWs(blackPlayerId);
        await Promise.all([
          (async () => {
            await waitForEvent(whiteSocket, 'connect');
            whiteSocket.emit(WS.JoinRoom, { roomId, playerId: whitePlayerId });
            await waitForEvent(whiteSocket, WS.RoomWaiting);
          })(),
          (async () => {
            await waitForEvent(blackSocket, 'connect');
            blackSocket.emit(WS.JoinRoom, { roomId, playerId: blackPlayerId });
            await waitForEvent(blackSocket, WS.RoomReady);
          })(),
        ]);
      });

      it('should broadcast room:move to both players on a valid move', async () => {
        const movePromiseW = waitForEvent(whiteSocket, WS.RoomMove);
        const movePromiseB = waitForEvent(blackSocket, WS.RoomMove);

        whiteSocket.emit(WS.MakeMove, {
          roomId,
          playerId: whitePlayerId,
          from: 'e2',
          to: 'e4',
        });

        const [moveW, moveB] = await Promise.all([movePromiseW, movePromiseB]);

        expect(moveW).toMatchObject({ san: 'e4', from: 'e2', to: 'e4' });
        expect(moveB).toMatchObject({ san: 'e4', from: 'e2', to: 'e4' });
      });

      it('should broadcast a black move after white', async () => {
        const move1W = waitForEvent(whiteSocket, WS.RoomMove);
        const move1B = waitForEvent(blackSocket, WS.RoomMove);
        whiteSocket.emit(WS.MakeMove, {
          roomId,
          playerId: whitePlayerId,
          from: 'e2',
          to: 'e4',
        });
        await Promise.all([move1W, move1B]);

        const move2W = waitForEvent(whiteSocket, WS.RoomMove);
        const move2B = waitForEvent(blackSocket, WS.RoomMove);
        blackSocket.emit(WS.MakeMove, {
          roomId,
          playerId: blackPlayerId,
          from: 'e7',
          to: 'e5',
        });
        const [move2Result] = await Promise.all([move2W, move2B]);

        expect(move2Result).toMatchObject({ san: 'e5', from: 'e7', to: 'e5' });
      });

      it('should receive room:error for an illegal move', async () => {
        const errorPromise = waitForEvent<{ message: string }>(whiteSocket, WS.RoomError);

        whiteSocket.emit(WS.MakeMove, {
          roomId,
          playerId: whitePlayerId,
          from: 'e2',
          to: 'e5',
        });

        const error = await errorPromise;
        expect(error.message).toBeDefined();
      });

      it('should receive room:error when it is not the player turn', async () => {
        const errorPromise = waitForEvent<{ message: string }>(blackSocket, WS.RoomError);

        blackSocket.emit(WS.MakeMove, {
          roomId,
          playerId: blackPlayerId,
          from: 'e7',
          to: 'e5',
        });

        const error = await errorPromise;
        expect(error.message).toBeDefined();
      });
    });

    describe('client:drawOffer + client:drawResponse', () => {
      beforeEach(async () => {
        whiteSocket = connectWs(whitePlayerId);
        blackSocket = connectWs(blackPlayerId);
        await Promise.all([
          (async () => {
            await waitForEvent(whiteSocket, 'connect');
            whiteSocket.emit(WS.JoinRoom, { roomId, playerId: whitePlayerId });
            await waitForEvent(whiteSocket, WS.RoomWaiting);
          })(),
          (async () => {
            await waitForEvent(blackSocket, 'connect');
            blackSocket.emit(WS.JoinRoom, { roomId, playerId: blackPlayerId });
            await waitForEvent(blackSocket, WS.RoomReady);
          })(),
        ]);
      });

      it('should send draw offer to the opponent', async () => {
        const drawOfferPromise = waitForEvent<{ offeredBy: string }>(blackSocket, WS.RoomDrawOffer);
        whiteSocket.emit(WS.DrawOffer, { roomId, playerId: whitePlayerId });
        const offer = await drawOfferPromise;

        expect(offer.offeredBy).toBe(whitePlayerId);
      });

      it('should broadcast draw response when opponent accepts', async () => {
        const drawOfferPromise = waitForEvent(blackSocket, WS.RoomDrawOffer);
        whiteSocket.emit(WS.DrawOffer, { roomId, playerId: whitePlayerId });
        await drawOfferPromise;

        const drawResponseW = waitForEvent(whiteSocket, WS.RoomDrawResponse);
        const drawResponseB = waitForEvent(blackSocket, WS.RoomDrawResponse);

        blackSocket.emit(WS.DrawResponse, {
          roomId,
          playerId: blackPlayerId,
          accept: true,
        });

        const [result] = await Promise.all([drawResponseW, drawResponseB]);
        expect(result).toMatchObject({ gameOver: true });
      });

      it('should broadcast draw response when opponent declines', async () => {
        const drawOfferPromise = waitForEvent(blackSocket, WS.RoomDrawOffer);
        whiteSocket.emit(WS.DrawOffer, { roomId, playerId: whitePlayerId });
        await drawOfferPromise;

        const drawResponseW = waitForEvent(whiteSocket, WS.RoomDrawResponse);
        const drawResponseB = waitForEvent(blackSocket, WS.RoomDrawResponse);

        blackSocket.emit(WS.DrawResponse, {
          roomId,
          playerId: blackPlayerId,
          accept: false,
        });

        const [drawResult] = await Promise.all([drawResponseW, drawResponseB]);
        expect((drawResult as Record<string, unknown>).draw).toBe(false);
      });
    });

    describe('client:resignGame', () => {
      beforeEach(async () => {
        whiteSocket = connectWs(whitePlayerId);
        blackSocket = connectWs(blackPlayerId);
        await Promise.all([
          (async () => {
            await waitForEvent(whiteSocket, 'connect');
            whiteSocket.emit(WS.JoinRoom, { roomId, playerId: whitePlayerId });
            await waitForEvent(whiteSocket, WS.RoomWaiting);
          })(),
          (async () => {
            await waitForEvent(blackSocket, 'connect');
            blackSocket.emit(WS.JoinRoom, { roomId, playerId: blackPlayerId });
            await waitForEvent(blackSocket, WS.RoomReady);
          })(),
        ]);
      });

      it('should broadcast room:resign to both players', async () => {
        const resignW = waitForEvent(whiteSocket, WS.RoomResignGame);
        const resignB = waitForEvent(blackSocket, WS.RoomResignGame);

        whiteSocket.emit(WS.PlayerResign, { roomId, playerId: whitePlayerId });

        const [result] = await Promise.all([resignW, resignB]);
        expect(result).toMatchObject({ gameOver: true });
      });

      it('should receive room:error when game is already finished', async () => {
        whiteSocket.emit(WS.PlayerResign, { roomId, playerId: whitePlayerId });
        await Promise.all([
          waitForEvent(whiteSocket, WS.RoomResignGame),
          waitForEvent(blackSocket, WS.RoomResignGame),
        ]);

        const errorPromise = waitForEvent<{ message: string }>(blackSocket, WS.RoomError);
        blackSocket.emit(WS.PlayerResign, { roomId, playerId: blackPlayerId });
        const error = await errorPromise;

        expect(error.message).toBeDefined();
      });
    });

    describe('client:getGameState', () => {
      beforeEach(async () => {
        whiteSocket = connectWs(whitePlayerId);
        blackSocket = connectWs(blackPlayerId);
        await Promise.all([
          (async () => {
            await waitForEvent(whiteSocket, 'connect');
            whiteSocket.emit(WS.JoinRoom, { roomId, playerId: whitePlayerId });
            await waitForEvent(whiteSocket, WS.RoomWaiting);
          })(),
          (async () => {
            await waitForEvent(blackSocket, 'connect');
            blackSocket.emit(WS.JoinRoom, { roomId, playerId: blackPlayerId });
            await waitForEvent(blackSocket, WS.RoomReady);
          })(),
        ]);
      });

      it('should return game state via room:gameStateResponse', async () => {
        const statePromise = waitForEvent(whiteSocket, WS.RoomGameStateResponse);
        whiteSocket.emit(WS.GetGameState, { roomId });
        const state = (await statePromise) as Record<string, unknown>;

        expect(state.gameId).toBe(roomId);
        expect(state.fen).toBeDefined();
        expect(state.turn).toBe(PlayerColor.White);
        expect(state.status).toBe('active');
      });

      it('should return room:error for a non-existent room', async () => {
        const errorPromise = waitForEvent<{ message: string }>(whiteSocket, WS.RoomError);
        whiteSocket.emit(WS.GetGameState, { roomId: 'NONEXIST' });
        const error = await errorPromise;

        expect(error.message).toBeDefined();
      });
    });

    describe('handleDisconnect', () => {
      it('should emit room:playerDisconnect when a connected player disconnects', async () => {
        whiteSocket = connectWs(whitePlayerId);
        blackSocket = connectWs(blackPlayerId);

        await Promise.all([
          (async () => {
            await waitForEvent(whiteSocket, 'connect');
            whiteSocket.emit(WS.JoinRoom, { roomId, playerId: whitePlayerId });
            await waitForEvent(whiteSocket, WS.RoomWaiting);
          })(),
          (async () => {
            await waitForEvent(blackSocket, 'connect');
            blackSocket.emit(WS.JoinRoom, { roomId, playerId: blackPlayerId });
            await waitForEvent(blackSocket, WS.RoomReady);
          })(),
        ]);

        const disconnectPromise = waitForEvent<{ playerId: string }>(
          whiteSocket,
          WS.RoomPlayerDisconnect,
        );
        blackSocket.close();
        const payload = await disconnectPromise;

        expect(payload.playerId).toBe(blackPlayerId);
      });
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // Full game flow: Scholar's Mate
  // ─────────────────────────────────────────────────────────────────────────
  describe("Full game: Scholar's Mate", () => {
    let roomId: string;
    let whitePlayerId: string;
    let blackPlayerId: string;
    let whiteSocket: Socket;
    let blackSocket: Socket;

    function waitForEvent<T = unknown>(
      socket: Socket,
      event: string,
      timeoutMs = 3000,
    ): Promise<T> {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error(`Timeout waiting for event: ${event}`)),
          timeoutMs,
        );
        socket.once(event, (payload: T) => {
          clearTimeout(timer);
          resolve(payload);
        });
      });
    }

    function makeMove(
      socket: Socket,
      otherSocket: Socket,
      playerId: string,
      from: string,
      to: string,
    ) {
      const movePromise = waitForEvent(socket, WS.RoomMove);
      const otherPromise = waitForEvent(otherSocket, WS.RoomMove);
      socket.emit(WS.MakeMove, { roomId, playerId, from, to });
      return Promise.all([movePromise, otherPromise]).then(([move]) => move);
    }

    function connectAndJoin(playerId: string): Promise<Socket> {
      return new Promise((resolve, reject) => {
        const socket = io(`${baseUrl}/${WS_NAMESPACE}`, {
          transports: ['websocket'],
          forceNew: true,
          reconnection: false,
        });
        const timer = setTimeout(() => {
          socket.close();
          reject(new Error('Connection timeout'));
        }, 5000);

        socket.on('connect', () => {
          clearTimeout(timer);

          if (
            typeof playerId === 'string' &&
            typeof whitePlayerId === 'string' &&
            playerId === whitePlayerId
          ) {
            socket.emit(WS.JoinRoom, { roomId, playerId });
            socket.once(WS.RoomWaiting, () => resolve(socket));
          } else {
            socket.emit(WS.JoinRoom, { roomId, playerId });
            socket.once(WS.RoomReady, () => resolve(socket));
          }
        });
      });
    }

    beforeAll(async () => {
      const createRes = await request(app.getHttpServer())
        .post('/games')
        .send({ playerName: 'ScholarWhite' })
        .expect(201);

      roomId = createRes.body.roomId;
      whitePlayerId = createRes.body.playerId;

      const joinRes = await request(app.getHttpServer())
        .post(`/games/${roomId}/join`)
        .send({ playerName: 'ScholarBlack' })
        .expect(201);

      blackPlayerId = joinRes.body.playerId;

      whiteSocket = await connectAndJoin(whitePlayerId);
      blackSocket = await connectAndJoin(blackPlayerId);
    }, 15000);

    afterAll(() => {
      if (whiteSocket?.connected) whiteSocket.close();
      if (blackSocket?.connected) blackSocket.close();
    });

    it("should complete Scholar's Mate (1.e4 e5 2.Bc4 Nc6 3.Qh5 Nf6 4.Qxf7#)", async () => {
      const move1 = await makeMove(whiteSocket, blackSocket, whitePlayerId, 'e2', 'e4');
      expect(move1).toMatchObject({ san: 'e4', from: 'e2', to: 'e4' });

      const move2 = await makeMove(blackSocket, whiteSocket, blackPlayerId, 'e7', 'e5');
      expect(move2).toMatchObject({ san: 'e5', from: 'e7', to: 'e5' });

      const move3 = await makeMove(whiteSocket, blackSocket, whitePlayerId, 'f1', 'c4');
      expect(move3).toMatchObject({ san: 'Bc4', from: 'f1', to: 'c4' });

      const move4 = await makeMove(blackSocket, whiteSocket, blackPlayerId, 'b8', 'c6');
      expect(move4).toMatchObject({ san: 'Nc6', from: 'b8', to: 'c6' });

      const move5 = await makeMove(whiteSocket, blackSocket, whitePlayerId, 'd1', 'h5');
      expect(move5).toMatchObject({ san: 'Qh5', from: 'd1', to: 'h5' });

      const move6 = await makeMove(blackSocket, whiteSocket, blackPlayerId, 'g8', 'f6');
      expect(move6).toMatchObject({ san: 'Nf6', from: 'g8', to: 'f6' });

      const move7 = await makeMove(whiteSocket, blackSocket, whitePlayerId, 'h5', 'f7');
      expect(move7).toMatchObject({
        san: 'Qxf7#',
        checkmate: true,
        gameOver: true,
      });

      const stateRes = await request(app.getHttpServer()).get(`/games/${roomId}`).expect(200);
      expect(stateRes.body).toMatchObject({
        gameId: roomId,
        checkmate: true,
        gameOver: true,
        status: 'finished',
      });

      const historyRes = await request(app.getHttpServer())
        .get(`/games/${roomId}/history`)
        .expect(200);
      expect(historyRes.body.moves).toHaveLength(7);
      expect(historyRes.body.moves.map((m: { san: string }) => m.san)).toEqual([
        'e4',
        'e5',
        'Bc4',
        'Nc6',
        'Qh5',
        'Nf6',
        'Qxf7#',
      ]);
    }, 15000);
  });
});
