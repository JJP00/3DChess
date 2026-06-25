import { ApiProperty } from '@nestjs/swagger';
import { GameStatus } from 'src/shared/enums';

export class ListGamesQueryDTO {
  @ApiProperty({
    description: 'Filter by game status',
    enum: GameStatus,
    required: false,
    example: 'active',
  })
  status?: GameStatus;

  @ApiProperty({
    description: 'Maximum number of games to return (1-100)',
    required: false,
    default: 20,
    minimum: 1,
    maximum: 100,
    example: 20,
  })
  limit?: number;

  @ApiProperty({
    description: 'Number of games to skip for pagination',
    required: false,
    default: 0,
    minimum: 0,
    example: 0,
  })
  offset?: number;
}
