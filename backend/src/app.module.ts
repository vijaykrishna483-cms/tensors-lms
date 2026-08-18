import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { RedisModule } from './redis/redis.module';
import { AuthModule } from './auth/auth.module';
import { ExamModule } from './exam/exam.module';
import { AnswerModule } from './answer/answer.module';
import { TimerModule } from './timer/timer.module';
import { RealTimeModule } from './real-time/real-time.module';
import { AdminModule } from './admin/admin.module';
import { ScheduleModule } from '@nestjs/schedule';
import { ConfigModule } from '@nestjs/config';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    ScheduleModule.forRoot(),
    DatabaseModule,
    RedisModule,
    AuthModule,
    ExamModule,
    AnswerModule,
    TimerModule,
    RealTimeModule,
    AdminModule,
  ],
})
export class AppModule {}
