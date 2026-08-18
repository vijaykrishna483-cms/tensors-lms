import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminService } from './admin.service';
import { AdminController } from './admin.controller';
import { Exam } from '../database/entities/exam.entity';
import { Question } from '../database/entities/question.entity';
import { Submission } from '../database/entities/submission.entity';
import { User } from '../database/entities/user.entity';
import { Violation } from '../database/entities/violation.entity';

import { Answer } from '../database/entities/answer.entity';
import { QuestionFlag } from '../database/entities/question-flag.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Exam, Question, Submission, User, Violation, Answer, QuestionFlag])],
  providers: [AdminService],
  controllers: [AdminController],
})
export class AdminModule {}
