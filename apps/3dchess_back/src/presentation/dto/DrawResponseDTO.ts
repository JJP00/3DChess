import { ApiProperty } from '@nestjs/swagger';

export class DrawResponseDTO {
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
    description: 'Player response to draw offer',
    example: 'false',
  })
  accept: boolean;
}
