import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { RedisService } from '../redis/redis.service';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { Submission } from '../database/entities/submission.entity';
import { Answer } from '../database/entities/answer.entity';

@Injectable()
export class BatchWriteService {
  private readonly logger = new Logger(BatchWriteService.name);

  constructor(
    private readonly redisService: RedisService,
    @InjectRepository(Submission)
    private readonly submissionRepository: Repository<Submission>,
    @InjectRepository(Answer)
    private readonly answerRepository: Repository<Answer>,
  ) {}

  // Run every 5 seconds
  @Cron('*/5 * * * * *')
  async handleBatchWrite() {
    // Fetch up to 100 dirty exams
    const dirtyExams = await this.redisService.getDirtyExams(100);
    if (!dirtyExams || dirtyExams.length === 0) {
      return; 
    }

    this.logger.log(`Processing ${dirtyExams.length} dirty exam sessions...`);

    // We process each asynchronously in parallel, or sequentially
    for (const key of dirtyExams) {
      const [userIdStr, examIdStr] = key.split(':');
      const userId = parseInt(userIdStr, 10);
      const examId = parseInt(examIdStr, 10);

      const state = await this.redisService.getExamState(userId, examId);
      if (!state || !state.answers || Object.keys(state.answers).length === 0) {
        continue;
      }

      await this.saveAnswersToDatabase(userId, examId, state.answers);
    }
  }

  private async saveAnswersToDatabase(userId: number, examId: number, answers: Record<string, string>) {
    try {
      // Find submission for the user and exam
      const submission = await this.submissionRepository.findOne({
        where: { user_id: userId, exam_id: examId },
      });

      if (!submission) {
        this.logger.warn(`No submission found for User: ${userId}, Exam: ${examId}`);
        return;
      }

      const submissionId = submission.id;

      // Extract existing answers to check if we UPDATE or INSERT
      const existingAnswers = await this.answerRepository.find({
        where: { submission_id: submissionId, question_id: In(Object.keys(answers).map(Number)) }
      });

      const existingAnswersMap = new Map();
      for (const ans of existingAnswers) {
        existingAnswersMap.set(ans.question_id.toString(), ans);
      }

      const answersToSave = [];

      for (const [questionIdStr, selectedOption] of Object.entries(answers)) {
        if (existingAnswersMap.has(questionIdStr)) {
          // Update
          const existing = existingAnswersMap.get(questionIdStr);
          existing.selected_option = selectedOption;
          answersToSave.push(existing);
        } else {
          // Insert
          const newAnswer = this.answerRepository.create({
            submission_id: submissionId,
            question_id: parseInt(questionIdStr, 10),
            selected_option: selectedOption,
          });
          answersToSave.push(newAnswer);
        }
      }

      if (answersToSave.length > 0) {
         await this.answerRepository.save(answersToSave);
      }

    } catch (error) {
      this.logger.error(`Failed to batch write answers: User ${userId}, Exam ${examId}`, error);
      // Re-add to dirty list to try again later
      await this.redisService.markDirty(userId, examId);
    }
  }
}
