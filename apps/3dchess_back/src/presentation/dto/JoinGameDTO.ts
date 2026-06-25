import { ApiProperty } from '@nestjs/swagger';

export class JoinGameDTO {
  @ApiProperty({
    description: "Black player's nickname",
    example: 'Pepealms',
  })
  blackPlayer: string;
}
