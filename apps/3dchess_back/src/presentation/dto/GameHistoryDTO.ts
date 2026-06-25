import { ApiProperty } from '@nestjs/swagger';
import { MoveRecordDTO } from './MoveRecordDTO';

export class GameHistoryDTO {
  @ApiProperty({
    description: 'Ordered list of moves played',
    type: [MoveRecordDTO],
  })
  moves: MoveRecordDTO[];

  @ApiProperty({
    description: 'Full PGN string of the game',
    example: '1. e4 e5 2. Nf3 Nc6',
  })
  pgn: string;
}
