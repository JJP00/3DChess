import { ApiProperty } from '@nestjs/swagger';
import { GameStateDTO } from './GameStateDTO';

export class PaginatedGamesDTO {
  @ApiProperty({
    description: 'List of games matching the query',
    type: [GameStateDTO],
  })
  items: GameStateDTO[];

  @ApiProperty({
    description: 'Total number of games matching the query (ignoring limit/offset)',
    example: 42,
  })
  total: number;

  @ApiProperty({
    description: 'Maximum number of items returned',
    example: 20,
  })
  limit: number;

  @ApiProperty({
    description: 'Number of items skipped',
    example: 0,
  })
  offset: number;
}
