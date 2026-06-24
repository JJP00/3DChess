import { Module } from '@nestjs/common';
import { AppController } from './presentation/controllers/app.controller';
import { AppService } from './application/service/app.service';
import { GameService } from './application/service/Game.service';
import { DatabaseModule } from './infrastructure/config/database.module';
import { PersistenceModule } from './infrastructure/persistence/persistence.module';

@Module({
  imports: [DatabaseModule, PersistenceModule],
  controllers: [AppController],
  providers: [AppService, GameService],
})
export class AppModule {}
