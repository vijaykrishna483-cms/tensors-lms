import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../redis/redis.service';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Submission } from '../database/entities/submission.entity';

@Injectable()
export class TimerService {
  private readonly logger = new Logger(TimerService.name);

  constructor(
    private readonly redisService: RedisService,
    @InjectRepository(Submission)
    private readonly submissionRepository: Repository<Submission>,
  ) {}

  async startTimer(userId: number, examId: number, durationMinutes: number) {
    const key = `exam_timer:${userId}:${examId}`;
    
    // Check if start time already exists (in case user resumes exam)
    let startTimeStr = await this.redisService.client.get(key);
    if (!startTimeStr) {
      const startTime = Date.now();
      await this.redisService.client.set(key, startTime.toString());
      this.logger.log(`Timer started for User: ${userId}, Exam: ${examId} at ${startTime}`);
      return startTime;
    }
    
    return parseInt(startTimeStr, 10);
  }

  async getRemainingTime(userId: number, examId: number, durationMinutes: number): Promise<number> {
    const key = `exam_timer:${userId}:${examId}`;
    const startTimeStr = await this.redisService.client.get(key);
    
    if (!startTimeStr) {
      return 0; // Exam hasn't started
    }

    const startTime = parseInt(startTimeStr, 10);
    const endTime = startTime + durationMinutes * 60 * 1000;
    const now = Date.now();
    
    const remainingTime = Math.max(0, endTime - now);
    return remainingTime; // In milliseconds
  }
}
