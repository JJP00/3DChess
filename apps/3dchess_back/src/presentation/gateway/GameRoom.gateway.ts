import { Inject } from '@nestjs/common';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { IGameService } from 'src/application/service/IGameService';
import { Server, Socket } from 'socket.io';
import { RoomPlayerDTO } from '../dto/RoomPlayerDTO';
import { MoveDTO } from '../dto/MoveDTO';
import { emitWsError } from 'src/shared/wsErrorMapper';
import { WS, type ClientToServerEvents, type ServerToClientEvents } from '@3dchess/shared';
import { DrawResponseDTO } from '../dto/DrawResponseDTO';
import { RoomIdDTO } from '../dto/RoomIdDTO';

@WebSocketGateway({
  cors: { origin: process.env.CORS_ORIGIN ?? '*' },
  namespace: 'games',
})
export class GameRoomGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server<ClientToServerEvents, ServerToClientEvents>;

  constructor(@Inject(IGameService) private readonly gameService: IGameService) {}

  handleConnection(client: Socket) {
    console.log(`Player connected: ${client.id}`);
  }

  handleDisconnect(client: Socket<ClientToServerEvents, ServerToClientEvents>) {
    console.log(`Player disconnected: ${client.id}`);
    const { roomId, playerId } = client.data;
    if (roomId && playerId) {
      client.to(roomId).emit(WS.RoomPlayerDisconnect, { playerId });
    }
  }

  @SubscribeMessage(WS.JoinRoom)
  async handleJoinRoom(
    client: Socket<ClientToServerEvents, ServerToClientEvents>,
    body: RoomPlayerDTO,
  ) {
    // console.log(
    //   `>>> joinroom, socketId: ${client.id} | playerId: ${body.playerId} | roomId: ${body.roomId}`,
    // );
    const gameState = await this.gameService.getGameState(body.roomId);
    if (gameState.isLeft())
      return emitWsError(gameState.value, client, 'Game room cannot be joined, try again!');

    const state = gameState.value;
    const { white, black } = state.playersId;

    if (body.playerId !== white && body.playerId !== black) {
      client.emit(WS.RoomError, {
        message: `Not a player of room: ${body.roomId}`,
      });
      return;
    }

    const sockets = await this.server.in(body.roomId).fetchSockets();
    if (sockets.some((s) => s.data.playerId === body.playerId)) {
      client.emit(WS.RoomError, { message: 'You are already in this room.' });
      return;
    }

    client.data.playerId = body.playerId;
    client.data.roomId = body.roomId;

    const numClients = sockets.length;
    await client.join(body.roomId);

    if (numClients === 1) {
      this.server.to(body.roomId).emit(WS.RoomReady, state);
    } else {
      client.emit(WS.RoomWaiting, state);
    }
  }

  @SubscribeMessage(WS.MakeMove)
  async handleMakeMove(client: Socket<ClientToServerEvents, ServerToClientEvents>, body: MoveDTO) {
    const move = await this.gameService.makeMove(
      body.roomId,
      body.playerId,
      body.from,
      body.to,
      body.promotion,
    );

    if (move.isLeft())
      return emitWsError(move.value, client, 'Move cannot be executed, try again!');

    this.server.to(body.roomId).emit(WS.RoomMove, move.value);
  }

  @SubscribeMessage(WS.DrawOffer)
  async handleDrawOffer(
    client: Socket<ClientToServerEvents, ServerToClientEvents>,
    body: RoomPlayerDTO,
  ) {
    const drawOffer = await this.gameService.offerDraw(body.roomId, body.playerId);

    if (drawOffer.isLeft())
      return emitWsError(drawOffer.value, client, 'Draw offer cannot be executed, try again!');

    const sockets = await this.server.in(body.roomId).fetchSockets();

    const rivalSocket = sockets.find((s) => s.data.playerId !== body.playerId);

    if (rivalSocket) {
      rivalSocket.emit(WS.RoomDrawOffer, {
        roomId: body.roomId,
        offeredBy: drawOffer.value.pendingDrawOffer!.offeredBy,
        offeredAt: drawOffer.value.pendingDrawOffer!.offeredAt,
      });
    }
  }

  @SubscribeMessage(WS.DrawResponse)
  async handleDrawResponse(
    client: Socket<ClientToServerEvents, ServerToClientEvents>,
    body: DrawResponseDTO,
  ) {
    const drawResponse = await this.gameService.respondToDraw(
      body.roomId,
      body.playerId,
      body.accept,
    );

    if (drawResponse.isLeft())
      return emitWsError(drawResponse.value, client, 'Draw offer cannot be executed, try again!');

    this.server.to(body.roomId).emit(WS.RoomDrawResponse, drawResponse.value);
  }

  @SubscribeMessage(WS.PlayerResign)
  async handlePlayerResign(
    client: Socket<ClientToServerEvents, ServerToClientEvents>,
    body: RoomPlayerDTO,
  ) {
    const playerResignResponse = await this.gameService.resign(body.roomId, body.playerId);

    if (playerResignResponse.isLeft())
      return emitWsError(playerResignResponse.value, client, 'Cannot be resigned, try again!');

    this.server.to(body.roomId).emit(WS.RoomResignGame, playerResignResponse.value);
  }

  @SubscribeMessage(WS.GetGameState)
  async handleGetGameState(
    client: Socket<ClientToServerEvents, ServerToClientEvents>,
    body: RoomIdDTO,
  ) {
    const gameState = await this.gameService.getGameState(body.roomId);

    if (gameState.isLeft())
      return emitWsError(gameState.value, client, 'Unable to retrieve game state, try again!');

    client.emit(WS.RoomGameStateResponse, gameState.value);
  }
}
