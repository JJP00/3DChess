import { ApiProperty } from '@nestjs/swagger';

export class LeaveGameDTO {
  @ApiProperty({
    description: "Player's id who wants to leave the game",
    example: '00000000-0000-4000-8000-000000000001',
  })
  playerId: string;
}
