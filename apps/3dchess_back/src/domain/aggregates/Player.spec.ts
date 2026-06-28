import { Player } from './Player';
import { PlayerValidationError } from 'src/shared/domainError';
import { PlayerColor } from 'src/shared/enums';
import { UniqueEntityID } from 'src/shared/ddd';

describe('Player', () => {
  describe('create', () => {
    it('should create a player with valid name and color (happy path)', () => {
      const result = Player.create('JunPeng', PlayerColor.White);

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value).toBeInstanceOf(Player);
        expect(result.value.name).toBe('JunPeng');
        expect(result.value.color).toBe(PlayerColor.White);
      }
    });

    it('should create a player with an optional id', () => {
      const id = UniqueEntityID.create();
      const result = Player.create('JunPeng', PlayerColor.Black, id);

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.id.equals(id)).toBe(true);
      }
    });

    it('should trim whitespace from the name', () => {
      const result = Player.create('  JunPeng  ', PlayerColor.White);

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.name).toBe('JunPeng');
      }
    });

    it('should fail when name is shorter than 3 characters', () => {
      const result = Player.create('ab', PlayerColor.White);

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value).toBeInstanceOf(PlayerValidationError);
        expect(result.value.errorMessage).toBe('Player name must be at least 3 characters long');
      }
    });

    it('should accept name with exactly 3 characters', () => {
      const result = Player.create('abc', PlayerColor.White);

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.name).toBe('abc');
      }
    });

    it('should fail when name is longer than 30 characters', () => {
      const longName = 'a'.repeat(31);
      const result = Player.create(longName, PlayerColor.White);

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value).toBeInstanceOf(PlayerValidationError);
        expect(result.value.errorMessage).toBe('Player name must be at most 30 characters long');
      }
    });

    it('should accept name with exactly 30 characters', () => {
      const name30 = 'a'.repeat(30);
      const result = Player.create(name30, PlayerColor.White);

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.name).toBe(name30);
      }
    });

    it('should fail when name contains special characters', () => {
      const result = Player.create('hello world', PlayerColor.White);

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value).toBeInstanceOf(PlayerValidationError);
        expect(result.value.errorMessage).toBe(
          'Player name can only contain letters, numbers, underscores and dots',
        );
      }
    });

    it('should fail when name contains hyphens', () => {
      const result = Player.create('hello-world', PlayerColor.White);

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value).toBeInstanceOf(PlayerValidationError);
        expect(result.value.errorMessage).toBe(
          'Player name can only contain letters, numbers, underscores and dots',
        );
      }
    });

    it('should accept name with underscores and dots', () => {
      const result = Player.create('hello_world.test', PlayerColor.White);

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.name).toBe('hello_world.test');
      }
    });

    it('should accept name with numbers', () => {
      const result = Player.create('player123', PlayerColor.White);

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.name).toBe('player123');
      }
    });

    describe('reserved names', () => {
      const reservedNames = ['admin', 'root', 'sysadmin', 'support', 'moderator', 'null'];

      reservedNames.forEach((name) => {
        it(`should reject reserved name '${name}' (lowercase)`, () => {
          const result = Player.create(name, PlayerColor.White);

          expect(result.isLeft()).toBe(true);
          if (result.isLeft()) {
            expect(result.value).toBeInstanceOf(PlayerValidationError);
            expect(result.value.errorMessage).toBe(`Player name '${name}' is reserved`);
          }
        });

        it(`should reject reserved name '${name}' (uppercase)`, () => {
          const result = Player.create(name.toUpperCase(), PlayerColor.White);

          expect(result.isLeft()).toBe(true);
          if (result.isLeft()) {
            expect(result.value).toBeInstanceOf(PlayerValidationError);
            expect(result.value.errorMessage).toBe(
              `Player name '${name.toUpperCase()}' is reserved`,
            );
          }
        });
      });
    });

    it('should create a player with Black color', () => {
      const result = Player.create('Player1', PlayerColor.Black);

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.color).toBe(PlayerColor.Black);
      }
    });
  });
});
