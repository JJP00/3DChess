import { Socket } from 'socket.io';
import {
  DomainError,
  GameError,
  GameNotFound,
  InvalidGameStatus,
  PlayerValidationError,
  RepositoryError,
} from './domainError';

export function emitWsError(error: DomainError, client: Socket, fallbackMessage?: string): void {
  if (error instanceof GameNotFound) {
    client.emit('roomError', {
      message: error.errorMessage ?? 'Game room not found.',
    });
    return;
  }
  if (error instanceof GameError || error instanceof InvalidGameStatus) {
    client.emit('roomError', {
      message: error.errorMessage ?? 'Invalid game action.',
    });
    return;
  }
  if (error instanceof PlayerValidationError) {
    client.emit('roomError', {
      message: error.errorMessage ?? 'Invalid player data.',
    });
    return;
  }
  if (error instanceof RepositoryError) {
    client.emit('roomError', {
      message: fallbackMessage ?? 'Something went wrong, try again!',
    });
    return;
  }
  client.emit('roomError', {
    message: fallbackMessage ?? 'Something went wrong, try again!',
  });
}
