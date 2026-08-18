import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './entities/user.entity';
import { Exam } from './entities/exam.entity';
import { Question } from './entities/question.entity';
import { Submission } from './entities/submission.entity';
import { Answer } from './entities/answer.entity';
import { Violation } from './entities/violation.entity';
import { QuestionFlag } from './entities/question-flag.entity';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT) || 5432,
      username: process.env.DB_USERNAME || 'postgres',
      password: process.env.DB_PASSWORD || 'asd', // defaults to your local setup
      database: process.env.DB_DATABASE || 'lms_db',
      entities: [User, Exam, Question, Submission, Answer, Violation, QuestionFlag],
      synchronize: true, // DEV ONLY: creates tables automatically
    }),
    TypeOrmModule.forFeature([User, Exam, Question, Submission, Answer, Violation, QuestionFlag]),
  ],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}
