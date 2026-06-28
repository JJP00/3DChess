import { AggregateRoot, UniqueEntityID } from 'src/shared/ddd';
import { PlayerValidationError } from 'src/shared/domainError';
import { Either, left, right } from 'src/shared/either';
import { PlayerColor } from 'src/shared/enums';

export interface PlayerProps {
  name: string;
  color: PlayerColor;
}

const RESERVED_NAMES = ['admin', 'root', 'sysadmin', 'support', 'moderator', 'null'];
const VALID_NAME_PATTERN = /^[a-zA-Z0-9_.]+$/;

export class Player extends AggregateRoot<PlayerProps> {
  constructor(props: PlayerProps, id?: UniqueEntityID) {
    super(props, id);
  }

  get name(): string {
    return this.props.name;
  }

  get color(): PlayerColor {
    return this.props.color;
  }

  static create(
    name: string,
    color: PlayerColor,
    id?: UniqueEntityID,
  ): Either<PlayerValidationError, Player> {
    const trimmedName = name.trim();

    if (trimmedName.length < 3) {
      return left(PlayerValidationError.create('Player name must be at least 3 characters long'));
    }

    if (trimmedName.length > 30) {
      return left(PlayerValidationError.create('Player name must be at most 30 characters long'));
    }

    if (!VALID_NAME_PATTERN.test(trimmedName)) {
      return left(
        PlayerValidationError.create(
          'Player name can only contain letters, numbers, underscores and dots',
        ),
      );
    }

    if (RESERVED_NAMES.includes(trimmedName.toLowerCase())) {
      return left(PlayerValidationError.create(`Player name '${trimmedName}' is reserved`));
    }

    return right(new Player({ name: trimmedName, color }, id));
  }
}
