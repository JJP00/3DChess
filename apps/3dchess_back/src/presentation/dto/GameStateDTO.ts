import { ApiProperty } from '@nestjs/swagger';
import { GameStatus, PlayerColor } from 'src/shared/enums';

export class GameStateDTO {
  @ApiProperty({
    description: 'Unique room code',
    example: 'ABCD1234',
  })
  gameId: string;

  @ApiProperty({
    description: 'FEN string of the current board position',
    example: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  })
  fen: string;

  @ApiProperty({
    description: 'Player whose turn it is',
    enum: PlayerColor,
    example: 'w',
  })
  turn: PlayerColor;

  @ApiProperty({
    description: 'Player names',
    example: { white: 'Pepe', black: 'Enrique' },
  })
  players: { white: string; black?: string };

  @ApiProperty({
    description: 'Player identifiers (UUIDs)',
    example: {
      white: 'aaaaaaaa-aaa-4aaa-aaaa-aaaaaaaaaaaa',
      black: 'bbbbbbbb-bbb-4bbb-bbbb-bbbbbbbbbbbb',
    },
  })
  playersId: { white: string; black?: string };

  @ApiProperty({
    description: 'Whether the current player is in check',
  })
  check: boolean;

  @ApiProperty({
    description: 'Whether the game ended in checkmate',
  })
  checkmate: boolean;

  @ApiProperty({
    description: 'Whether the game ended in stalemate',
  })
  stalemate: boolean;

  @ApiProperty({
    description: 'Whether the game ended in a draw',
  })
  draw: boolean;

  @ApiProperty({
    description: 'Whether the game has finished (checkmate, stalemate, draw, or resignation)',
  })
  gameOver: boolean;

  @ApiProperty({
    description: 'Number of half-moves played',
    example: 12,
  })
  moveCount: number;

  @ApiProperty({
    description: 'Pending draw offer details, or null if none',
    example: { offeredBy: 'aaaaaaaa-aaa-4aaa-aaaa-aaaaaaaaaaaa', offeredAt: 1717425600000 },
    nullable: true,
  })
  pendingDrawOffer: { offeredBy: string; offeredAt: number } | null;

  @ApiProperty({
    description: 'Current game status',
    enum: GameStatus,
    example: 'active',
  })
  status: GameStatus;

  @ApiProperty({
    description: 'Game result (e.g. checkmate, stalemate, draw, resignation, timeout)',
    required: false,
    example: 'checkmate',
  })
  result?: string;

  @ApiProperty({
    description: 'Winner colour, or null for draws',
    enum: PlayerColor,
    required: false,
    nullable: true,
    example: 'w',
  })
  winner?: PlayerColor | null;

  @ApiProperty({
    description: 'Date the game was played (start date)',
    required: false,
    example: '2026.06.25',
  })
  date?: string;

  @ApiProperty({
    description: 'ISO timestamp of game creation',
    example: '2026-06-25T14:30:00.000Z',
  })
  createdAt: string;

  @ApiProperty({
    description: 'ISO timestamp when the game finished',
    required: false,
    example: '2026-06-25T15:00:00.000Z',
  })
  finishedAt?: string;

  @ApiProperty({
    description: 'ISO timestamp of the last activity (move, draw offer, etc.)',
    example: '2026-06-25T14:45:00.000Z',
  })
  lastActivityAt: string;
}
