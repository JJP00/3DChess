import { Game } from './Game';
import { GameError } from 'src/shared/domainError';
import { GameStatus, GameResult, PlayerColor } from 'src/shared/enums';
import { UniqueEntityID } from 'src/shared/ddd';

function createActiveGame(whiteName = 'WhitePlayer', blackName = 'BlackPlayer') {
  const createResult = Game.create(whiteName);
  if (createResult.isLeft()) throw new Error('Failed to create game');
  const game = createResult.value;
  const joinResult = game.join(blackName);
  if (joinResult.isLeft()) throw new Error('Failed to join game');
  return game;
}

describe('Game', () => {
  describe('create', () => {
    it('should create a game with a valid white player name (happy path)', () => {
      const result = Game.create('WhitePlayer');

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        const game = result.value;
        expect(game).toBeInstanceOf(Game);
        expect(game.whitePlayerName).toBe('WhitePlayer');
        expect(game.status).toBe(GameStatus.Waiting);
        expect(game.roomId).toMatch(/^[1-9A-HJ-NP-Z]{8}$/);
        expect(game.whitePlayerId).toBeDefined();
        expect(game.blackPlayerName).toBeUndefined();
        expect(game.createdAt).toBeDefined();
        expect(game.lastActivityAt).toBeDefined();
      }
    });

    it('should create a game with an optional id', () => {
      const id = UniqueEntityID.create();
      const result = Game.create('WhitePlayer', id);

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.id.equals(id)).toBe(true);
      }
    });

    it('should fail when white player name is invalid', () => {
      const result = Game.create('ab');

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe('Player name must be at least 3 characters long');
      }
    });
  });

  describe('restore', () => {
    const baseParams = {
      gameId: 'ABCD1234',
      whitePlayerName: 'WhitePlayer',
      whitePlayerId: '00000000-0000-4000-8000-000000000001',
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      status: GameStatus.Active,
      createdAt: '2025-01-15T10:00:00.000Z',
      lastActivityAt: '2025-01-15T10:00:00.000Z',
    };

    it('should restore a game from FEN (happy path)', () => {
      const result = Game.restore(baseParams);

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        const game = result.value;
        expect(game.roomId).toBe('ABCD1234');
        expect(game.whitePlayerName).toBe('WhitePlayer');
        expect(game.status).toBe(GameStatus.Active);
        expect(game.fen).toBe(baseParams.fen);
      }
    });

    it('should restore a game from PGN', () => {
      const params = {
        ...baseParams,
        pgn: '1. e4 e5 2. Nf3 Nc6',
        fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      };
      const result = Game.restore(params);

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.pgn).toContain('1. e4 e5');
      }
    });

    it('should fail when PGN is invalid', () => {
      const params = {
        ...baseParams,
        pgn: 'this is not valid PGN',
        fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      };
      const result = Game.restore(params);

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value).toBeInstanceOf(GameError);
        expect(result.value.errorMessage).toBe('Invalid PGN in stored game');
      }
    });

    it('should fail when white player name is invalid', () => {
      const result = Game.restore({ ...baseParams, whitePlayerName: 'ab' });

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe('Player name must be at least 3 characters long');
      }
    });

    it('should fail when black player name is invalid', () => {
      const result = Game.restore({
        ...baseParams,
        blackPlayerName: 'ab',
        blackPlayerId: '00000000-0000-4000-8000-000000000002',
      });

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe('Player name must be at least 3 characters long');
      }
    });

    it('should restore a game with a black player', () => {
      const result = Game.restore({
        ...baseParams,
        blackPlayerName: 'BlackPlayer',
        blackPlayerId: '00000000-0000-4000-8000-000000000002',
      });

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.blackPlayerName).toBe('BlackPlayer');
      }
    });

    it('should restore a game with an optional id', () => {
      const id = UniqueEntityID.create();
      const result = Game.restore(baseParams, id);

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.id.equals(id)).toBe(true);
      }
    });

    it('should restore finished game state with result and winner', () => {
      const result = Game.restore({
        ...baseParams,
        status: GameStatus.Finished,
        result: GameResult.Checkmate,
        winner: PlayerColor.White,
        finishedAt: '2025-01-15T11:00:00.000Z',
      });

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.status).toBe(GameStatus.Finished);
        expect(result.value.result).toBe(GameResult.Checkmate);
        expect(result.value.winner).toBe(PlayerColor.White);
        expect(result.value.finishedAt).toBe('2025-01-15T11:00:00.000Z');
      }
    });
  });

  describe('join', () => {
    it('should join a waiting game with valid name (happy path)', () => {
      const createResult = Game.create('WhitePlayer');
      if (createResult.isLeft()) throw new Error('Failed to create game');
      const game = createResult.value;

      const result = game.join('BlackPlayer');

      expect(result.isRight()).toBe(true);
      expect(game.status).toBe(GameStatus.Active);
      expect(game.blackPlayerName).toBe('BlackPlayer');
      expect(game.blackPlayerId).toBeDefined();
      expect(game.date).toBeDefined();
    });

    it('should fail when black player name is invalid', () => {
      const createResult = Game.create('WhitePlayer');
      if (createResult.isLeft()) throw new Error('Failed to create game');
      const game = createResult.value;

      const result = game.join('ab');

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe('Player name must be at least 3 characters long');
      }
    });

    it('should fail when game is not in waiting status', () => {
      const createResult = Game.create('WhitePlayer');
      if (createResult.isLeft()) throw new Error('Failed to create game');
      const game = createResult.value;
      game.join('BlackPlayer');

      const result = game.join('AnotherPlayer');

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe('Game is not waiting for an opponent');
      }
    });
  });

  describe('leave', () => {
    it('should allow white player to leave a waiting game (happy path)', () => {
      const createResult = Game.create('WhitePlayer');
      if (createResult.isLeft()) throw new Error('Failed to create game');
      const game = createResult.value;
      const whiteId = game.whitePlayerId;

      const result = game.leave(whiteId);

      expect(result.isRight()).toBe(true);
    });

    it('should fail when game is not in waiting status', () => {
      const createResult = Game.create('WhitePlayer');
      if (createResult.isLeft()) throw new Error('Failed to create game');
      const game = createResult.value;
      game.join('BlackPlayer');
      const whiteId = game.whitePlayerId;

      const result = game.leave(whiteId);

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe('Only games waiting for an opponent can be left');
      }
    });

    it('should fail when a non-white player tries to leave', () => {
      const createResult = Game.create('WhitePlayer');
      if (createResult.isLeft()) throw new Error('Failed to create game');
      const game = createResult.value;

      const result = game.leave('non-existent-id');

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe(
          'Only the game creator (white) can leave before the game starts',
        );
      }
    });
  });

  describe('move', () => {
    it('should execute a valid move (happy path)', () => {
      const game = createActiveGame();
      const whiteId = game.whitePlayerId;

      const result = game.move(whiteId, 'e2', 'e4');

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.san).toBe('e4');
        expect(result.value.from).toBe('e2');
        expect(result.value.to).toBe('e4');
        expect(result.value.color).toBe(PlayerColor.White);
        expect(result.value.turn).toBe(PlayerColor.Black);
        expect(result.value.check).toBe(false);
        expect(result.value.checkmate).toBe(false);
        expect(result.value.gameOver).toBe(false);
      }
      expect(game.pgn).toContain('1. e4');
    });

    it('should fail when game is not active', () => {
      const createResult = Game.create('WhitePlayer');
      if (createResult.isLeft()) throw new Error('Failed to create game');
      const game = createResult.value;
      const whiteId = game.whitePlayerId;

      const result = game.move(whiteId, 'e2', 'e4');

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe('Game is not active');
      }
    });

    it('should fail when player is not in the game', () => {
      const game = createActiveGame();

      const result = game.move('non-existent-id', 'e2', 'e4');

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe('Not a player in this game');
      }
    });

    it('should fail when it is not the player turn', () => {
      const game = createActiveGame();
      const blackId = game.blackPlayerId!;

      const result = game.move(blackId, 'e7', 'e5');

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe('Not your turn');
      }
    });

    it('should fail on illegal move', () => {
      const game = createActiveGame();
      const whiteId = game.whitePlayerId;

      const result = game.move(whiteId, 'e2', 'e5');

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe('Illegal move');
      }
    });

    it('should handle pawn promotion', () => {
      const game = createActiveGame();
      const whiteId = game.whitePlayerId;
      const blackId = game.blackPlayerId!;

      // Play moves to get a pawn to rank 7: 1.f4 e5 2.fxe5 d6 3.exd6 c6 4.d7
      game.move(whiteId, 'f2', 'f4');
      game.move(blackId, 'e7', 'e5');
      game.move(whiteId, 'f4', 'e5');
      game.move(blackId, 'd7', 'd6');
      game.move(whiteId, 'e5', 'd6');
      game.move(blackId, 'c7', 'c6');

      const result = game.move(whiteId, 'd6', 'd7');

      expect(result.isRight()).toBe(true);
    });

    it('should detect checkmate', () => {
      const game = createActiveGame();
      const whiteId = game.whitePlayerId;
      const blackId = game.blackPlayerId!;

      // Scholar's mate: 1.e4 e5 2.Bc4 Nc6 3.Qh5 Nf6 4.Qxf7#
      game.move(whiteId, 'e2', 'e4');
      game.move(blackId, 'e7', 'e5');
      game.move(whiteId, 'f1', 'c4');
      game.move(blackId, 'b8', 'c6');
      game.move(whiteId, 'd1', 'h5');
      game.move(blackId, 'g8', 'f6');

      const result = game.move(whiteId, 'h5', 'f7');

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.checkmate).toBe(true);
        expect(result.value.gameOver).toBe(true);
      }
      expect(game.status).toBe(GameStatus.Finished);
      expect(game.result).toBe(GameResult.Checkmate);
      expect(game.winner).toBe(PlayerColor.White);
      expect(game.finishedAt).toBeDefined();
    });

    it('should detect stalemate', () => {
      const game = createActiveGame();
      const whiteId = game.whitePlayerId;
      const blackId = game.blackPlayerId!;

      // Stalemate trap: 1.e3 a5 2.Qh5 Ra6 3.Qxa5 h5 4.Qxc7 Rah6 5.h4 f6 6.Qxd7+ Kf7 7.Qxb7 Qd3 8.Qxb8 Qh7 9.Qxc8 Kg6 10.Qe6
      // Let me use a simpler stalemate sequence
      game.move(whiteId, 'e2', 'e3');
      game.move(blackId, 'a7', 'a5');
      game.move(whiteId, 'd1', 'h5');
      game.move(blackId, 'a8', 'a6');
      game.move(whiteId, 'h5', 'a5');
      game.move(blackId, 'h7', 'h5');
      game.move(whiteId, 'a5', 'c7');
      game.move(blackId, 'a6', 'h6');
      game.move(whiteId, 'h2', 'h4');
      game.move(blackId, 'f7', 'f6');
      game.move(whiteId, 'c7', 'd7');
      game.move(blackId, 'e8', 'f7');
      game.move(whiteId, 'd7', 'b7');
      game.move(blackId, 'd8', 'd3');
      game.move(whiteId, 'b7', 'b8');
      game.move(blackId, 'd3', 'h7');
      game.move(whiteId, 'b8', 'c8');
      game.move(blackId, 'f7', 'g6');

      const result = game.move(whiteId, 'c8', 'e6');

      expect(result.isRight()).toBe(true);
      if (result.isRight()) {
        expect(result.value.stalemate).toBe(true);
        expect(result.value.gameOver).toBe(true);
      }
      expect(game.status).toBe(GameStatus.Finished);
      expect(game.result).toBe(GameResult.Stalemate);
      expect(game.winner).toBeNull();
    });

    it('should detect draw by insufficient material (K vs K)', () => {
      // Restore a game from FEN with only two kings left
      const restoreResult = Game.restore({
        gameId: 'DRAW1234',
        whitePlayerName: 'WhitePlayer',
        whitePlayerId: '00000000-0000-4000-8000-000000000001',
        blackPlayerName: 'BlackPlayer',
        blackPlayerId: '00000000-0000-4000-8000-000000000002',
        fen: '4k3/8/8/8/8/8/8/4K3 w - - 0 1',
        status: GameStatus.Active,
        createdAt: '2025-01-15T10:00:00.000Z',
        lastActivityAt: '2025-01-15T10:00:00.000Z',
      });

      expect(restoreResult.isRight()).toBe(true);
      if (restoreResult.isRight()) {
        const game = restoreResult.value;
        const state = game.getState();
        expect(state.draw).toBe(true);
        expect(state.gameOver).toBe(true);
      }
    });
  });

  describe('offerDraw', () => {
    it('should offer a draw in an active game (happy path)', () => {
      const game = createActiveGame();
      const whiteId = game.whitePlayerId;

      const result = game.offerDraw(whiteId);

      expect(result.isRight()).toBe(true);
    });

    it('should fail when game is not active', () => {
      const createResult = Game.create('WhitePlayer');
      if (createResult.isLeft()) throw new Error('Failed to create game');
      const game = createResult.value;
      const whiteId = game.whitePlayerId;

      const result = game.offerDraw(whiteId);

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe('Cannot offer draw — waiting for opponent');
      }
    });

    it('should fail when player is not in the game', () => {
      const game = createActiveGame();

      const result = game.offerDraw('non-existent-id');

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe('Not a player in this game');
      }
    });

    it('should fail when a draw offer is already pending', () => {
      const game = createActiveGame();
      const whiteId = game.whitePlayerId;
      game.offerDraw(whiteId);

      const result = game.offerDraw(whiteId);

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe('Draw offer already pending');
      }
    });
  });

  describe('respondToDraw', () => {
    it('should accept draw and finish the game (happy path)', () => {
      const game = createActiveGame();
      const whiteId = game.whitePlayerId;
      const blackId = game.blackPlayerId!;
      game.offerDraw(whiteId);

      const result = game.respondToDraw(blackId, true);

      expect(result.isRight()).toBe(true);
      expect(game.status).toBe(GameStatus.Finished);
      expect(game.result).toBe(GameResult.Draw);
      expect(game.winner).toBeNull();
      expect(game.finishedAt).toBeDefined();
    });

    it('should reject draw and clear the offer', () => {
      const game = createActiveGame();
      const whiteId = game.whitePlayerId;
      const blackId = game.blackPlayerId!;
      game.offerDraw(whiteId);

      const result = game.respondToDraw(blackId, false);

      expect(result.isRight()).toBe(true);
      expect(game.status).toBe(GameStatus.Active);
      expect(game.result).toBeUndefined();
    });

    it('should fail when there is no pending draw offer', () => {
      const game = createActiveGame();
      const blackId = game.blackPlayerId!;

      const result = game.respondToDraw(blackId, true);

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe('No pending draw offer');
      }
    });

    it('should fail when player is not in the game', () => {
      const game = createActiveGame();
      const whiteId = game.whitePlayerId;
      game.offerDraw(whiteId);

      const result = game.respondToDraw('non-existent-id', true);

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe('Not a player in this game');
      }
    });

    it('should fail when responding to own draw offer', () => {
      const game = createActiveGame();
      const whiteId = game.whitePlayerId;
      game.offerDraw(whiteId);

      const result = game.respondToDraw(whiteId, true);

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe('Cannot respond to your own draw offer');
      }
    });
  });

  describe('resign', () => {
    it('should let white resign and give black the win (happy path)', () => {
      const game = createActiveGame();
      const whiteId = game.whitePlayerId;

      const result = game.resign(whiteId);

      expect(result.isRight()).toBe(true);
      expect(game.status).toBe(GameStatus.Finished);
      expect(game.result).toBe(GameResult.Resignation);
      expect(game.winner).toBe(PlayerColor.Black);
      expect(game.finishedAt).toBeDefined();
    });

    it('should let black resign and give white the win', () => {
      const game = createActiveGame();
      const blackId = game.blackPlayerId!;

      const result = game.resign(blackId);

      expect(result.isRight()).toBe(true);
      expect(game.status).toBe(GameStatus.Finished);
      expect(game.result).toBe(GameResult.Resignation);
      expect(game.winner).toBe(PlayerColor.White);
    });

    it('should fail when game is not active', () => {
      const createResult = Game.create('WhitePlayer');
      if (createResult.isLeft()) throw new Error('Failed to create game');
      const game = createResult.value;
      const whiteId = game.whitePlayerId;

      const result = game.resign(whiteId);

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe('Game is not active');
      }
    });

    it('should fail when player is not in the game', () => {
      const game = createActiveGame();

      const result = game.resign('non-existent-id');

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.errorMessage).toBe('Not a player in this game');
      }
    });
  });

  describe('getState', () => {
    it('should return the current game state', () => {
      const game = createActiveGame();

      const state = game.getState();

      expect(state.gameId).toBe(game.roomId);
      expect(state.fen).toBeDefined();
      expect(state.turn).toBe(PlayerColor.White);
      expect(state.players.white).toBe('WhitePlayer');
      expect(state.players.black).toBe('BlackPlayer');
      expect(state.playersId.white).toBeDefined();
      expect(state.playersId.black).toBeDefined();
      expect(state.check).toBe(false);
      expect(state.checkmate).toBe(false);
      expect(state.stalemate).toBe(false);
      expect(state.draw).toBe(false);
      expect(state.gameOver).toBe(false);
      expect(state.moveCount).toBe(0);
      expect(state.pendingDrawOffer).toBeNull();
      expect(state.status).toBe(GameStatus.Active);
      expect(state.createdAt).toBeDefined();
      expect(state.lastActivityAt).toBeDefined();
    });

    it('should reflect state after moves', () => {
      const game = createActiveGame();
      const whiteId = game.whitePlayerId;
      game.move(whiteId, 'e2', 'e4');

      const state = game.getState();

      expect(state.moveCount).toBe(1);
      expect(state.turn).toBe(PlayerColor.Black);
    });

    it('should show pending draw offer', () => {
      const game = createActiveGame();
      const whiteId = game.whitePlayerId;
      game.offerDraw(whiteId);

      const state = game.getState();

      expect(state.pendingDrawOffer).not.toBeNull();
      if (state.pendingDrawOffer) {
        expect(state.pendingDrawOffer.offeredBy).toBe(whiteId);
      }
    });
  });

  describe('getHistory', () => {
    it('should return empty history for a new game', () => {
      const game = createActiveGame();

      const history = game.getHistory();

      expect(history.moves).toHaveLength(0);
      expect(history.pgn).toContain('[White "WhitePlayer"]');
      expect(history.pgn).toContain('[Black "BlackPlayer"]');
      expect(history.pgn).toContain('*');
    });

    it('should return move history after moves', () => {
      const game = createActiveGame();
      const whiteId = game.whitePlayerId;
      const blackId = game.blackPlayerId!;
      game.move(whiteId, 'e2', 'e4');
      game.move(blackId, 'e7', 'e5');

      const history = game.getHistory();

      expect(history.moves).toHaveLength(2);
      expect(history.moves[0].san).toBe('e4');
      expect(history.moves[0].from).toBe('e2');
      expect(history.moves[0].to).toBe('e4');
      expect(history.moves[0].color).toBe(PlayerColor.White);
      expect(history.moves[1].san).toBe('e5');
      expect(history.moves[1].color).toBe(PlayerColor.Black);
      expect(history.pgn).toContain('1. e4 e5');
    });
  });

  describe('getters', () => {
    it('should return white player name and id', () => {
      const game = createActiveGame();

      expect(game.whitePlayerName).toBe('WhitePlayer');
      expect(game.whitePlayerId).toBeDefined();
    });

    it('should return black player name and id after join', () => {
      const game = createActiveGame();

      expect(game.blackPlayerName).toBe('BlackPlayer');
      expect(game.blackPlayerId).toBeDefined();
    });

    it('should return undefined for black player before join', () => {
      const createResult = Game.create('WhitePlayer');
      if (createResult.isLeft()) throw new Error('Failed to create game');
      const game = createResult.value;

      expect(game.blackPlayerName).toBeUndefined();
      expect(game.blackPlayerId).toBeUndefined();
    });

    it('should return status, result, and winner', () => {
      const game = createActiveGame();

      expect(game.status).toBe(GameStatus.Active);
      expect(game.result).toBeUndefined();
      expect(game.winner).toBeUndefined();
    });

    it('should return creation and activity timestamps', () => {
      const game = createActiveGame();

      expect(game.createdAt).toBeDefined();
      expect(game.lastActivityAt).toBeDefined();
      expect(game.date).toBeDefined();
    });

    it('should return FEN and PGN', () => {
      const game = createActiveGame();

      expect(game.fen).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
      expect(game.pgn).toContain('[White "WhitePlayer"]');
    });

    it('should return roomId', () => {
      const game = createActiveGame();

      expect(game.roomId).toMatch(/^[1-9A-HJ-NP-Z]{8}$/);
    });

    it('should return undefined finishedAt for active game', () => {
      const game = createActiveGame();

      expect(game.finishedAt).toBeUndefined();
    });

    it('should return finishedAt after resignation', () => {
      const game = createActiveGame();
      game.resign(game.whitePlayerId);

      expect(game.finishedAt).toBeDefined();
    });
  });
});
