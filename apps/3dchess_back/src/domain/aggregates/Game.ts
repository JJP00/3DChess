import { Chess, Move } from 'chess.js';
import { Player } from './Player';
import { AggregateRoot, UniqueEntityID } from 'src/shared/ddd';
import { Either, left, right } from 'src/shared/either';
import { DomainError, GameError } from 'src/shared/domainError';
import { GameStatus, GameResult, PlayerColor } from 'src/shared/enums';
import { customAlphabet } from 'nanoid';
import type {
  MoveRecord,
  GameRestoreParams,
  GameState,
  MoveResult,
} from 'src/domain/interfaces/game.interfaces';

export interface GameProps {
  roomId: string;
  date?: string;
  createdAt: string;
  finishedAt?: string;
  lastActivityAt: string;
  whitePlayer: Player;
  blackPlayer?: Player;
  chessBoard: Chess;
  status: GameStatus;
  pendingDrawOffer?: { offeredBy: string; offeredAt: number };
  result?: GameResult;
  winner?: PlayerColor | null;
}

export class Game extends AggregateRoot<GameProps> {
  private static generateRoomCode = customAlphabet('123456789ABCDEFGHJKMNPQRSTUVWXYZ', 8);

  constructor(props: GameProps, id?: UniqueEntityID) {
    super(props, id);
  }

  static create(whitePlayerName: string, id?: UniqueEntityID): Either<DomainError, Game> {
    const whitePlayerRes = Player.create(whitePlayerName, PlayerColor.White);
    if (whitePlayerRes.isLeft()) {
      return left(whitePlayerRes.value);
    }
    const chessBoard = new Chess();
    const status = GameStatus.Waiting;
    const roomId = this.generateRoomCode();
    const now = new Date().toISOString();

    return right(
      new Game(
        {
          roomId,
          createdAt: now,
          lastActivityAt: now,
          whitePlayer: whitePlayerRes.value,
          chessBoard,
          status,
        },
        id,
      ),
    );
  }

  static restore(params: GameRestoreParams, id?: UniqueEntityID): Either<DomainError, Game> {
    const chessBoard = new Chess();

    if (params.pgn) {
      try {
        chessBoard.loadPgn(params.pgn);
      } catch {
        return left(GameError.create('Invalid PGN in stored game'));
      }
    } else {
      chessBoard.load(params.fen);
    }
    const whitePlayerRes = Player.create(
      params.whitePlayerName,
      PlayerColor.White,
      UniqueEntityID.create(params.whitePlayerId),
    );

    if (whitePlayerRes.isLeft()) {
      return left(whitePlayerRes.value);
    }

    let blackPlayer: Player | undefined;
    if (params.blackPlayerName) {
      const blackPlayerRes = Player.create(
        params.blackPlayerName,
        PlayerColor.Black,
        UniqueEntityID.create(params.blackPlayerId),
      );
      if (blackPlayerRes.isLeft()) {
        return left(blackPlayerRes.value);
      }
      blackPlayer = blackPlayerRes.value;
    }

    chessBoard.setHeader('White', params.whitePlayerName);
    if (params.blackPlayerName) {
      chessBoard.setHeader('Black', params.blackPlayerName);
    }
    chessBoard.setHeader('Date', params.createdAt.slice(0, 10).replace(/-/g, '.'));

    return right(
      new Game(
        {
          roomId: params.gameId,
          date: params.createdAt.slice(0, 10).replace(/-/g, '.'),
          createdAt: params.createdAt,
          finishedAt: params.finishedAt,
          lastActivityAt: params.lastActivityAt,
          whitePlayer: whitePlayerRes.value,
          blackPlayer,
          chessBoard,
          status: params.status,
          result: params.result,
          winner: params.winner,
        },
        id,
      ),
    );
  }

  leave(playerId: string): Either<GameError, Game> {
    if (this.props.status !== GameStatus.Waiting) {
      return left(GameError.create('Only games waiting for an opponent can be left'));
    }

    if (playerId !== this.props.whitePlayer.id.value) {
      return left(
        GameError.create('Only the game creator (white) can leave before the game starts'),
      );
    }

    return right(this);
  }

  join(blackPlayerName: string): Either<DomainError, Game> {
    if (this.props.status !== GameStatus.Waiting) {
      return left(GameError.create('Game is not waiting for an opponent'));
    }

    const blackPlayerRes = Player.create(blackPlayerName, PlayerColor.Black);
    if (blackPlayerRes.isLeft()) {
      return left(blackPlayerRes.value);
    }
    this.props.blackPlayer = blackPlayerRes.value;
    this.props.status = GameStatus.Active;
    this.props.date = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
    this.props.lastActivityAt = new Date().toISOString();

    this.props.chessBoard.setHeader('White', this.props.whitePlayer.name);
    this.props.chessBoard.setHeader('Black', this.props.blackPlayer.name);
    this.props.chessBoard.setHeader('Date', this.props.date);
    return right(this);
  }

  move(
    playerId: string,
    from: string,
    to: string,
    promotion?: string,
  ): Either<GameError, MoveResult> {
    if (this.props.status !== GameStatus.Active) {
      return left(GameError.create('Game is not active'));
    }

    const player = this.findPlayerById(playerId);
    if (!player) {
      return left(GameError.create('Not a player in this game'));
    }

    if (player.color !== this.toPlayerColor(this.props.chessBoard.turn())) {
      return left(GameError.create('Not your turn'));
    }

    let chessMove: Move;
    try {
      chessMove = this.props.chessBoard.move({ from, to, promotion });
    } catch {
      return left(GameError.create('Illegal move'));
    }

    //propuesta empate rechazado
    this.props.pendingDrawOffer = undefined;
    this.props.lastActivityAt = new Date().toISOString();

    const turnColor = this.toPlayerColor(this.props.chessBoard.turn());

    const moveResult: MoveResult = {
      san: chessMove.san,
      from: chessMove.from,
      to: chessMove.to,
      color: this.toPlayerColor(chessMove.color),
      fen: this.props.chessBoard.fen(),
      turn: turnColor,
      check: this.props.chessBoard.isCheck(),
      checkmate: this.props.chessBoard.isCheckmate(),
      stalemate: this.props.chessBoard.isStalemate(),
      draw: this.props.chessBoard.isDraw(),
      gameOver: this.props.chessBoard.isGameOver(),
    };

    if (this.props.chessBoard.isGameOver()) {
      this.props.status = GameStatus.Finished;
      this.props.finishedAt = new Date().toISOString();
      if (this.props.chessBoard.isCheckmate()) {
        this.props.result = GameResult.Checkmate;
        this.props.winner =
          this.props.chessBoard.turn() === 'w' ? PlayerColor.Black : PlayerColor.White;
      } else if (this.props.chessBoard.isStalemate()) {
        this.props.result = GameResult.Stalemate;
        this.props.winner = null;
      } else {
        this.props.result = GameResult.Draw;
        this.props.winner = null;
      }
    }

    return right(moveResult);
  }

  offerDraw(playerId: string): Either<GameError, Game> {
    if (this.props.status !== GameStatus.Active || !this.props.blackPlayer) {
      return left(GameError.create('Cannot offer draw \u2014 waiting for opponent'));
    }

    const player = this.findPlayerById(playerId);
    if (!player) {
      return left(GameError.create('Not a player in this game'));
    }

    if (this.props.pendingDrawOffer) {
      return left(GameError.create('Draw offer already pending'));
    }

    this.props.pendingDrawOffer = { offeredBy: player.id.value, offeredAt: Date.now() };
    this.props.lastActivityAt = new Date().toISOString();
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

    if (player.id.value === this.props.pendingDrawOffer.offeredBy) {
      return left(GameError.create('Cannot respond to your own draw offer'));
    }

    if (!accept) {
      this.props.pendingDrawOffer = undefined;
      this.props.lastActivityAt = new Date().toISOString();
      return right(this);
    }

    this.props.status = GameStatus.Finished;
    this.props.result = GameResult.Draw;
    this.props.winner = null;
    this.props.pendingDrawOffer = undefined;
    this.props.finishedAt = new Date().toISOString();
    this.props.lastActivityAt = this.props.finishedAt;
    return right(this);
  }

  resign(playerId: string): Either<GameError, Game> {
    if (this.props.status !== GameStatus.Active) {
      return left(GameError.create('Game is not active'));
    }

    const player = this.findPlayerById(playerId);
    if (!player) {
      return left(GameError.create('Not a player in this game'));
    }

    const opponentColor =
      player.color === PlayerColor.White ? PlayerColor.Black : PlayerColor.White;

    this.props.status = GameStatus.Finished;
    this.props.result = GameResult.Resignation;
    this.props.winner = opponentColor;
    this.props.pendingDrawOffer = undefined;
    this.props.finishedAt = new Date().toISOString();
    this.props.lastActivityAt = this.props.finishedAt;
    return right(this);
  }

  getState(): GameState {
    const turn = this.toPlayerColor(this.props.chessBoard.turn());
    return {
      gameId: this.props.roomId,
      fen: this.props.chessBoard.fen(),
      turn,
      players: {
        white: this.props.whitePlayer.name,
        black: this.props.blackPlayer?.name,
      },
      playersId: {
        white: this.props.whitePlayer.id.value,
        black: this.props.blackPlayer?.id.value,
      },
      check: this.props.chessBoard.isCheck(),
      checkmate: this.props.chessBoard.isCheckmate(),
      stalemate: this.props.chessBoard.isStalemate(),
      draw: this.props.chessBoard.isDraw(),
      gameOver: this.props.chessBoard.isGameOver() || this.props.status === GameStatus.Finished,
      moveCount: this.props.chessBoard.history().length,
      pendingDrawOffer: this.props.pendingDrawOffer ?? null,
      status: this.props.status,
      result: this.props.result,
      winner: this.props.winner,
      date: this.props.date,
      createdAt: this.props.createdAt,
      finishedAt: this.props.finishedAt,
      lastActivityAt: this.props.lastActivityAt,
    };
  }

  getHistory(): { moves: MoveRecord[]; pgn: string } {
    const history = this.props.chessBoard.history({ verbose: true });
    const moves: MoveRecord[] = history.map((move) => {
      const record: MoveRecord = {
        san: move.san,
        from: move.from,
        to: move.to,
        color: this.toPlayerColor(move.color),
      };
      if (move.promotion) {
        record.promotion = move.promotion;
      }
      return record;
    });
    return { moves, pgn: this.props.chessBoard.pgn() };
  }

  get roomId(): string {
    return this.props.roomId;
  }

  get whitePlayerName(): string {
    return this.props.whitePlayer.name;
  }

  get whitePlayerId(): string {
    return this.props.whitePlayer.id.value;
  }

  get blackPlayerName(): string | undefined {
    return this.props.blackPlayer?.name;
  }

  get blackPlayerId(): string | undefined {
    return this.props.blackPlayer?.id.value;
  }

  get status(): GameStatus {
    return this.props.status;
  }

  get result(): GameResult | undefined {
    return this.props.result;
  }

  get winner(): PlayerColor | null | undefined {
    return this.props.winner;
  }

  get createdAt(): string {
    return this.props.createdAt;
  }

  get finishedAt(): string | undefined {
    return this.props.finishedAt;
  }

  get lastActivityAt(): string {
    return this.props.lastActivityAt;
  }

  get date(): string | undefined {
    return this.props.date;
  }

  get fen(): string {
    return this.props.chessBoard.fen();
  }

  get pgn(): string {
    return this.props.chessBoard.pgn();
  }

  private findPlayerById(playerId: string): Player | undefined {
    if (this.props.whitePlayer.id.value === playerId) return this.props.whitePlayer;
    if (this.props.blackPlayer?.id.value === playerId) return this.props.blackPlayer;
    return undefined;
  }

  private toPlayerColor(chessColor: 'w' | 'b'): PlayerColor {
    return chessColor === 'w' ? PlayerColor.White : PlayerColor.Black;
  }
}
