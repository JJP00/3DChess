import { ApiProperty } from '@nestjs/swagger';

export class PlayerNameDTO {
  @ApiProperty({
    description: "Player's nickname",
    example: 'Pepealms',
  })
  playerName: string;
}
