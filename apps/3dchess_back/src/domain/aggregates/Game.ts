import { Chess, Move } from 'chess.js';
import { Player } from './Player';
import { AggregateRoot, UniqueEntityID } from 'src/shared/ddd';
import { Either, left, right } from 'src/shared/either';
import { DomainError, GameError } from 'src/shared/domainError';
import { customAlphabet } from 'nanoid';

export interface MoveRecord {
  san: string;
  from: string;
  to: string;
  color: 'w' | 'b';
  promotion?: string;
}

export interface GameState {
  gameId: string;
  fen: string;
  turn: 'white' | 'black';
  players: { white: string; black?: string };
  check: boolean;
  checkmate: boolean;
  stalemate: boolean;
  draw: boolean;
  gameOver: boolean;
  moveCount: number;
  pendingDrawOffer: { offeredBy: string; offeredAt: number } | null;
  status: 'waiting' | 'active' | 'finished';
  result?: string;
  winner?: 'white' | 'black' | null;
}

export interface MoveResult {
  san: string;
  from: string;
  to: string;
  color: 'w' | 'b';
  fen: string;
  turn: 'white' | 'black';
  check: boolean;
  checkmate: boolean;
  stalemate: boolean;
  draw: boolean;
  gameOver: boolean;
}

export interface GameProps {
  roomId: string;
  whitePlayer: Player;
  blackPlayer?: Player;
  chessBoard: Chess;
  status: 'waiting' | 'active' | 'finished';
  pendingDrawOffer?: { offeredBy: string; offeredAt: number };
  result?: 'checkmate' | 'stalemate' | 'draw' | 'resignation' | 'timeout';
  winner?: 'white' | 'black' | null;
}

export class Game extends AggregateRoot<GameProps> {
  private static generateRoomCode = customAlphabet('123456789ABCDEFGHJKMNPQRSTUVWXYZ', 8);

  constructor(props: GameProps, id?: UniqueEntityID) {
    super(props, id);
  }

  static create(whitePlayerName: string, id?: UniqueEntityID): Either<DomainError, Game> {
    const whitePlayerRes = Player.create(whitePlayerName, 'w');
    if (whitePlayerRes.isLeft()) {
      return left(whitePlayerRes.value);
    }
    const chessBoard = new Chess();
    const status = 'waiting';
    const roomId = this.generateRoomCode();

    return right(new Game({ roomId, whitePlayer: whitePlayerRes.value, chessBoard, status }, id));
  }

  join(blackPlayerName: string): Either<DomainError, Game> {
    if (this.props.status !== 'waiting') {
      return left(GameError.create('Game is not waiting for an opponent'));
    }

    const blackPlayerRes = Player.create(blackPlayerName, 'b');
    if (blackPlayerRes.isLeft()) {
      return left(blackPlayerRes.value);
    }

    this.props.blackPlayer = blackPlayerRes.value;
    this.props.status = 'active';
    return right(this);
  }

  move(
    playerId: string,
    from: string,
    to: string,
    promotion?: string,
  ): Either<GameError, MoveResult> {
    if (this.props.status !== 'active') {
      return left(GameError.create('Game is not active'));
    }

    const player = this.findPlayerById(playerId);
    if (!player) {
      return left(GameError.create('Not a player in this game'));
    }

    if (player.color !== this.props.chessBoard.turn()) {
      return left(GameError.create('Not your turn'));
    }

    let chessMove: Move;
    try {
      chessMove = this.props.chessBoard.move({ from, to, promotion });
    } catch {
      return left(GameError.create('Illegal move'));
    }

    this.props.pendingDrawOffer = undefined;

    const turnColor = this.props.chessBoard.turn() === 'w' ? 'white' : 'black';

    const moveResult: MoveResult = {
      san: chessMove.san,
      from: chessMove.from,
      to: chessMove.to,
      color: chessMove.color,
      fen: this.props.chessBoard.fen(),
      turn: turnColor,
      check: this.props.chessBoard.isCheck(),
      checkmate: this.props.chessBoard.isCheckmate(),
      stalemate: this.props.chessBoard.isStalemate(),
      draw: this.props.chessBoard.isDraw(),
      gameOver: this.props.chessBoard.isGameOver(),
    };

    if (this.props.chessBoard.isGameOver()) {
      this.props.status = 'finished';
      if (this.props.chessBoard.isCheckmate()) {
        this.props.result = 'checkmate';
        this.props.winner = this.props.chessBoard.turn() === 'w' ? 'black' : 'white';
      } else if (this.props.chessBoard.isStalemate()) {
        this.props.result = 'stalemate';
        this.props.winner = null;
      } else {
        this.props.result = 'draw';
        this.props.winner = null;
      }
    }

    return right(moveResult);
  }

  offerDraw(playerId: string): Either<GameError, Game> {
    if (this.props.status !== 'active' || !this.props.blackPlayer) {
      return left(GameError.create('Cannot offer draw \u2014 waiting for opponent'));
    }

    const player = this.findPlayerById(playerId);
    if (!player) {
      return left(GameError.create('Not a player in this game'));
    }

    if (this.props.pendingDrawOffer) {
      return left(GameError.create('Draw offer already pending'));
    }

    this.props.pendingDrawOffer = { offeredBy: player.name, offeredAt: Date.now() };
    return right(this);
  }

  respondToDraw(playerId: string, accept: boolean): Either<GameError, Game> {
    if (!this.props.pendingDrawOffer) {
      return left(GameError.create('No pending draw offer'));
    }

    const player = this.findPlayerById(playerId);
    if (!player) {
      return left(GameError.create('Not a player in this game'));
    }

    if (player.name === this.props.pendingDrawOffer.offeredBy) {
      return left(GameError.create('Cannot respond to your own draw offer'));
    }

    if (!accept) {
      this.props.pendingDrawOffer = undefined;
      return right(this);
    }

    this.props.status = 'finished';
    this.props.result = 'draw';
    this.props.winner = null;
    this.props.pendingDrawOffer = undefined;
    return right(this);
  }

  resign(playerId: string): Either<GameError, Game> {
    if (this.props.status !== 'active') {
      return left(GameError.create('Game is not active'));
    }

    const player = this.findPlayerById(playerId);
    if (!player) {
      return left(GameError.create('Not a player in this game'));
    }

    const opponentColor = player.color === 'w' ? 'black' : 'white';

    this.props.status = 'finished';
    this.props.result = 'resignation';
    this.props.winner = opponentColor;
    this.props.pendingDrawOffer = undefined;
    return right(this);
  }

  getState(): GameState {
    const turn = this.props.chessBoard.turn() === 'w' ? 'white' : 'black';
    return {
      gameId: this.props.roomId,
      fen: this.props.chessBoard.fen(),
      turn,
      players: {
        white: this.props.whitePlayer.name,
        black: this.props.blackPlayer?.name,
      },
      check: this.props.chessBoard.isCheck(),
      checkmate: this.props.chessBoard.isCheckmate(),
      stalemate: this.props.chessBoard.isStalemate(),
      draw: this.props.chessBoard.isDraw(),
      gameOver: this.props.chessBoard.isGameOver(),
      moveCount: this.props.chessBoard.history().length,
      pendingDrawOffer: this.props.pendingDrawOffer ?? null,
      status: this.props.status,
      result: this.props.result,
      winner: this.props.winner,
    };
  }

  getHistory(): { moves: MoveRecord[]; pgn: string } {
    const history = this.props.chessBoard.history({ verbose: true });
    const moves: MoveRecord[] = history.map((move) => {
      const record: MoveRecord = {
        san: move.san,
        from: move.from,
        to: move.to,
        color: move.color,
      };
      if (move.promotion) {
        record.promotion = move.promotion;
      }
      return record;
    });
    return { moves, pgn: this.props.chessBoard.pgn() };
  }

  private findPlayerById(playerId: string): Player | undefined {
    if (this.props.whitePlayer.id.value === playerId) return this.props.whitePlayer;
    if (this.props.blackPlayer?.id.value === playerId) return this.props.blackPlayer;
    return undefined;
  }
}
