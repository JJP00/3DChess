import {
  ConflictException,
  InternalServerErrorException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  DomainError,
  GameError,
  GameNotFound,
  InvalidGameStatus,
  PlayerValidationError,
  RepositoryError,
} from './domainError';

export function throwHttpError(error: DomainError, fallbackMessage?: string): never {
  const message = error.errorMessage ?? fallbackMessage ?? 'An unexpected error occurred';

  if (error instanceof GameNotFound) {
    throw new NotFoundException(message);
  }
  if (error instanceof GameError || error instanceof InvalidGameStatus) {
    throw new ConflictException(message);
  }
  if (error instanceof PlayerValidationError) {
    throw new UnprocessableEntityException(message);
  }
  if (error instanceof RepositoryError) {
    throw new InternalServerErrorException(message);
  }
  throw new InternalServerErrorException(message);
}
