import { Module, forwardRef } from '@nestjs/common';
import { SocketGateway } from './socket.gateway';
import { AuthModule } from '../auth/auth.module';
import { TimerModule } from '../timer/timer.module';
import { RedisModule } from '../redis/redis.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Exam } from '../database/entities/exam.entity';

@Module({
  imports: [
    AuthModule,
    TimerModule,
    RedisModule,
    TypeOrmModule.forFeature([Exam]),
  ],
  providers: [SocketGateway],
  exports: [SocketGateway],
})
export class RealTimeModule {}
