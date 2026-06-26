import { ApiProperty } from '@nestjs/swagger';

export class PlayerNameDTO {
  @ApiProperty({
    description: "White player's nickname",
    example: 'Pepealms',
  })
  playerName: string;
}
