export interface DomainError {
  errorMessage?: string;
  error?: unknown;
}

export class UnexpectedError implements DomainError {
  private _error: unknown;

  private constructor(error: unknown) {
    this._error = error;
  }

  get errorMessage() {
    return 'An unexpected error occurred';
  }
  get error() {
    return this._error;
  }

  public static create(err: unknown): UnexpectedError {
    return new UnexpectedError(err);
  }
}

export class PlayerValidationError implements DomainError {
  private _msg: string;

  private constructor(msg: string) {
    this._msg = msg;
  }

  get errorMessage() {
    return this._msg;
  }

  public static create(msg: string): PlayerValidationError {
    return new PlayerValidationError(msg);
  }
}

export class GameError implements DomainError {
  private _msg: string;

  private constructor(msg: string) {
    this._msg = msg;
  }

  get errorMessage() {
    return this._msg;
  }

  public static create(msg: string): GameError {
    return new GameError(msg);
  }
}

export class GameNotFound implements DomainError {
  private _msg: string;

  private constructor(msg: string) {
    this._msg = msg;
  }

  get errorMessage() {
    return this._msg;
  }

  public static create(roomID: string): GameNotFound {
    return new GameNotFound(`roomId: ${roomID} not found, try another ID.`);
  }
}

export class InvalidGameStatus implements DomainError {
  private _status: string;

  private constructor(status: string) {
    this._status = status;
  }

  get errorMessage() {
    return `Invalid game status: ${this._status}`;
  }

  public static create(status: string): InvalidGameStatus {
    return new InvalidGameStatus(status);
  }
}

export class RepositoryError implements DomainError {
  private _status: string;

  private constructor(status: string) {
    this._status = status;
  }

  get errorMessage() {
    return `Invalid game status: ${this._status}`;
  }

  public static create(status: string): RepositoryError {
    return new RepositoryError(status);
  }
}
