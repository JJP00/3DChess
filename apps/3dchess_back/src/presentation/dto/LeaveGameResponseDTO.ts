import { ApiProperty } from '@nestjs/swagger';

export class LeaveGameResponseDTO {
  @ApiProperty({
    description: 'Confirmation message',
    example: 'Successfully left the game',
  })
  message: string;
}
