import { Module } from '@nestjs/common';
import { AnswerController } from './answer.controller';
import { AnswerService } from './answer.service';
import { BatchWriteService } from './batch-write.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Submission } from '../database/entities/submission.entity';
import { Answer } from '../database/entities/answer.entity';
import { ScheduleModule } from '@nestjs/schedule';

@Module({
  imports: [
    TypeOrmModule.forFeature([Submission, Answer]),
    ScheduleModule.forRoot(), // Setup schedule for cron
  ],
  controllers: [AnswerController],
  providers: [AnswerService, BatchWriteService],
})
export class AnswerModule {}
