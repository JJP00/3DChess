import { ApiProperty } from '@nestjs/swagger';

export class RoomIdDTO {
  @ApiProperty({
    description: 'Human readable ID',
    example: 'ABCD1234',
  })
  roomId: string;
}
