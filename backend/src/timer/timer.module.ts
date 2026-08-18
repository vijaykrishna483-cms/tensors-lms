import { Module } from '@nestjs/common';
import { TimerService } from './timer.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Submission } from '../database/entities/submission.entity';
import { RedisModule } from '../redis/redis.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Submission]),
    RedisModule,
  ],
  providers: [TimerService],
  exports: [TimerService],
})
export class TimerModule {}
