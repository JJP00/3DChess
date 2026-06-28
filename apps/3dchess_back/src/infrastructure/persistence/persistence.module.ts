import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GameEntity } from 'src/domain/entity/GameEntity';
import { MemoryTypeORMRepository } from './MemoryTypeORMRepository';
import { IGameRepository } from 'src/domain/repository/IGameRepository';

@Module({
  imports: [TypeOrmModule.forFeature([GameEntity])],
  providers: [{ provide: IGameRepository, useClass: MemoryTypeORMRepository }],
  exports: [IGameRepository],
})
export class PersistenceModule {}
