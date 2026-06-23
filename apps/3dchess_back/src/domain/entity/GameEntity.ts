import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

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

  @Column({ nullable: true })
  blackPlayer: string;

  @Column({ nullable: false, default: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' })
  fen: string;

  @Column({ nullable: true })
  pgn: string;

  @Column({ default: 'waiting' })
  status: string;

  @Column({ nullable: true })
  result: string;

  @Column({ nullable: true })
  winner: string;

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
