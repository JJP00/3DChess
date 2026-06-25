import { ApiProperty } from '@nestjs/swagger';
import { PlayerColor } from 'src/shared/enums';

export class MoveRecordDTO {
  @ApiProperty({
    description: 'Move in Standard Algebraic Notation',
    example: 'e4',
  })
  san: string;

  @ApiProperty({
    description: 'Origin square',
    example: 'e2',
  })
  from: string;

  @ApiProperty({
    description: 'Destination square',
    example: 'e4',
  })
  to: string;

  @ApiProperty({
    description: 'Colour of the moving piece',
    enum: PlayerColor,
    example: 'w',
  })
  color: PlayerColor;

  @ApiProperty({
    description: 'Promotion piece, if the move was a promotion',
    required: false,
    example: 'q',
  })
  promotion?: string;
}
