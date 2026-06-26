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
import { GameNotFound, RepositoryError } from 'src/shared/domainError';
import { MoveDTO } from '../dto/MoveDTO';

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
  }

  @SubscribeMessage('joinroom')
  async handleJoinRoom(client: Socket, body: RoomPlayerDTO) {
    const gameState = await this.gameService.getGameState(body.roomId);
    if (gameState.isLeft()) {
      if (gameState.value instanceof RepositoryError) {
        client.emit('roomError', { message: 'Game room cannot be joined, try again!' });
        return;
      }
      if (gameState.value instanceof GameNotFound) {
        client.emit('roomError', {
          message: gameState.value.errorMessage ?? 'Game room not found.',
        });
        return;
      }
      client.emit('roomError', { message: 'Game room cannot be joined, try again!' });
      return;
    }

    const state = gameState.value;
    const { white, black } = state.playersId;

    if (body.playerId !== white && body.playerId !== black) {
      client.emit('roomError', {
        message: `Not a player of room: ${body.roomId}`,
      });
      return;
    }

    const room = this.server.sockets.adapter.rooms.get(body.roomId);
    const numClients = room ? room.size : 0;
    await client.join(body.roomId);

    if (numClients === 1) {
      this.server.to(body.roomId).emit('gameReady', { message: "Player's ready" });
    } else {
      client.emit('waitingPlayer', { message: 'Waiting...' });
    }
  }

  @SubscribeMessage('makeMove')
  async handleMakeMove(client: Socket, body: MoveDTO) {}
}
