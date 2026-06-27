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

@WebSocketGateway({
  cors: true,
  namespace: 'games',
})
export class GameRoomGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  constructor(@Inject(IGameService) private readonly gameService: IGameService) {}

  handleConnection(client: Socket) {
    console.log(`Player connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    console.log(`Player disconnected: ${client.id}`);
    const { roomId, playerId } = client.data;
    if (roomId && playerId) {
      client.to(roomId).emit('playerDisconnected', { playerId });
    }
  }

  @SubscribeMessage('joinroom')
  async handleJoinRoom(client: Socket, body: RoomPlayerDTO) {
    console.log(
      `joinroom, socketId: ${client.id} | playerId: ${body.playerId} | roomId: ${body.roomId}`,
    );
    const gameState = await this.gameService.getGameState(body.roomId);
    if (gameState.isLeft())
      return emitWsError(gameState.value, client, 'Game room cannot be joined, try again!');

    const state = gameState.value;
    const { white, black } = state.playersId;

    if (body.playerId !== white && body.playerId !== black) {
      client.emit('roomError', {
        message: `Not a player of room: ${body.roomId}`,
      });
      return;
    }

    const sockets = await this.server.in(body.roomId).fetchSockets();
    if (sockets.some((s) => s.data.playerId === body.playerId)) {
      client.emit('roomError', { message: 'You are already in this room.' });
      return;
    }

    client.data.playerId = body.playerId;
    client.data.roomId = body.roomId;

    const numClients = sockets.length;
    await client.join(body.roomId);

    if (numClients === 1) {
      this.server.to(body.roomId).emit('gameReady', state);
    } else {
      client.emit('waitingPlayer', state);
    }
  }

  @SubscribeMessage('makeMove')
  async handleMakeMove(client: Socket, body: MoveDTO) {
    const moveResult = await this.gameService.makeMove(
      body.roomId,
      body.playerId,
      body.from,
      body.to,
    );

    if (moveResult.isLeft())
      return emitWsError(moveResult.value, client, 'Move cannot be executed, try again!');

    this.server.to(body.roomId).emit('moveMade', moveResult.value);
  }
}
