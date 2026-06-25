import { ApiProperty } from '@nestjs/swagger';

export class CreateGameDTO {
  @ApiProperty({
    description: "White player's nickname",
    example: 'Pepealms',
    minLength: 1,
    maxLength: 30,
  })
  whitePlayer: string;
}
