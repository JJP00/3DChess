import { Module } from '@nestjs/common';
import { AppController } from './presentation/controllers/app.controller';
import { GameController } from './presentation/controllers/Game.controller';
import { AppService } from './application/service/app.service';
import { GameService } from './application/service/Game.service';
import { IGameService } from './application/service/IGameService';
import { DatabaseModule } from './infrastructure/config/database.module';
import { PersistenceModule } from './infrastructure/persistence/persistence.module';
import { GameRoomGateway } from './presentation/gateway/GameRoom.gateway';
import { ConfigModule } from '@nestjs/config';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    DatabaseModule,
    PersistenceModule,
  ],
  controllers: [AppController, GameController],
  providers: [AppService, { provide: IGameService, useClass: GameService }, GameRoomGateway],
})
export class AppModule {}
