import { Socket } from 'socket.io';
import {
  DomainError,
  GameError,
  GameNotFound,
  InvalidGameStatus,
  PlayerValidationError,
  RepositoryError,
} from './domainError';
import {
  ClientToServerEvents,
  ServerToClientEvents,
  WS,
} from 'src/presentation/gateway/gateway.interface';

export function emitWsError(
  error: DomainError,
  client: Socket<ClientToServerEvents, ServerToClientEvents>,
  fallbackMessage?: string,
): void {
  if (error instanceof GameNotFound) {
    client.emit(WS.RoomError, {
      message: error.errorMessage ?? 'Game room not found.',
    });
    return;
  }
  if (error instanceof GameError || error instanceof InvalidGameStatus) {
    client.emit(WS.RoomError, {
      message: error.errorMessage ?? 'Invalid game action.',
    });
    return;
  }
  if (error instanceof PlayerValidationError) {
    client.emit(WS.RoomError, {
      message: error.errorMessage ?? 'Invalid player data.',
    });
    return;
  }
  if (error instanceof RepositoryError) {
    client.emit(WS.RoomError, {
      message: fallbackMessage ?? 'Something went wrong, try again!',
    });
    return;
  }
  client.emit(WS.RoomError, {
    message: fallbackMessage ?? 'Something went wrong, try again!',
  });
}
