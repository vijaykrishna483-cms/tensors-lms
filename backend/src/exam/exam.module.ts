import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ExamController } from './exam.controller';
import { ExamService } from './exam.service';
import { Exam } from '../database/entities/exam.entity';
import { Question } from '../database/entities/question.entity';
import { Submission } from '../database/entities/submission.entity';
import { Answer } from '../database/entities/answer.entity';
import { Violation } from '../database/entities/violation.entity';
import { QuestionFlag } from '../database/entities/question-flag.entity';
import { TimerModule } from '../timer/timer.module';
import { AuthModule } from '../auth/auth.module';
import { RealTimeModule } from '../real-time/real-time.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Exam, Question, Submission, Answer, Violation, QuestionFlag]),
    TimerModule,
    AuthModule,
    RealTimeModule,
  ],
  controllers: [ExamController],
  providers: [ExamService],
})
export class ExamModule {}
