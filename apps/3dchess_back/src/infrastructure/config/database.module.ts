import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'better-sqlite3',
        database: configService.get<string>('DATABASE_PATH', 'data/3dchess.sqlite'),
        autoLoadEntities: true,
        synchronize: true, // Set to false in production if you use migrations
      }),
    }),
  ],
})
export class DatabaseModule {}
