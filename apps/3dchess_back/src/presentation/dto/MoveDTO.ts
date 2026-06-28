import { ApiProperty } from '@nestjs/swagger';

export class MoveDTO {
  @ApiProperty({
    description: 'Human readable ID',
    example: 'ABCD1234',
  })
  roomId: string;

  @ApiProperty({
    description: 'Player white or black UUID',
    example: 'aaaaaaaa-aaa-4aaa-aaaa-aaaaaaaaaaaa',
  })
  playerId: string;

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
    description: 'Promotion piece, if the move was a promotion',
    required: false,
    example: 'q',
  })
  promotion?: string;
}
