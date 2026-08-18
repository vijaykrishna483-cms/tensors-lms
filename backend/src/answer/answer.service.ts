import { Injectable } from '@nestjs/common';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class AnswerService {
  constructor(private readonly redisService: RedisService) {}

  async saveAnswerToRedis(userId: number, examId: number, answers: Record<string, string>) {
    // 1. Fetch current submission from DB if needed? 
    // Usually, the submission is created when Exam Starts. We assume it exists.
    
    // 2. Simply save to Redis and mark as dirty
    await this.redisService.saveAnswer(userId, examId, answers);
    return { success: true, message: 'Answers saved to Redis' };
  }
}
