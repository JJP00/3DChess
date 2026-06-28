import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { GameStatus, GameResult, PlayerColor } from 'src/shared/enums';

@Index(['status', 'createdAt'])
@Index(['status', 'lastActivityAt'])
@Index(['roomId', 'status'])
@Entity()
export class GameEntity {
  @PrimaryColumn()
  id: string;

  @Column({ nullable: false })
  roomId: string;

  @Column({ nullable: false })
  whitePlayer: string;

  @Column({ nullable: false })
  whitePlayerId: string;

  @Column({ nullable: true })
  blackPlayer: string;

  @Column({ nullable: true })
  blackPlayerId: string;

  @Column({ nullable: false, default: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' })
  fen: string;

  @Column({ nullable: true })
  pgn: string;

  @Column({ default: GameStatus.Waiting })
  status: GameStatus;

  @Column({ nullable: true })
  result: GameResult;

  @Column({ nullable: true })
  winner: PlayerColor;

  @Column()
  createdAt: string;

  @Column({ nullable: true })
  finishedAt: string;

  @Column()
  lastActivityAt: string;

  constructor(partial: Partial<GameEntity>) {
    Object.assign(this, partial);
  }
}
