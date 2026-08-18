import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Redis } from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  public readonly client: Redis;

  constructor() {
    this.client = process.env.REDIS_URL 
      ? new Redis(process.env.REDIS_URL) 
      : new Redis({ host: 'localhost', port: 6379 });
  }

  onModuleInit() {
    this.client.on('error', (err) => {
      console.error('Redis error:', err);
    });
    this.client.on('connect', () => {
      console.log('Connected to Redis');
    });
  }

  onModuleDestroy() {
    this.client.quit();
  }

  // A. Auth token/session storage
  async saveUserSession(userId: number, token: string) {
    await this.client.set(`session:${userId}`, token, 'EX', 3600); // 1 hour expiry
  }

  // B. Answer & Exam State
  async saveAnswer(userId: number, examId: number, answers: Record<string, string>) {
    const key = `exam_session:${userId}:${examId}`;
    
    // Fetch existing
    const stateStr = await this.client.get(key);
    let state = stateStr ? JSON.parse(stateStr) : { answers: {}, lastSaved: null };

    // Merge answers
    state.answers = { ...state.answers, ...answers };
    state.lastSaved = Date.now();

    // Save to key
    await this.client.set(key, JSON.stringify(state));

    // Mark as dirty
    await this.client.sadd('dirty_exams', `${userId}:${examId}`);
  }

  async getExamState(userId: number, examId: number) {
    const key = `exam_session:${userId}:${examId}`;
    const data = await this.client.get(key);
    return data ? JSON.parse(data) : { answers: {}, lastSaved: null };
  }

  async getDirtyExams(count: number = 100) {
    return this.client.spop('dirty_exams', count); // Pop limits dirty set size
  }

  async clearExamState(userId: number, examId: number) {
    const key = `exam_session:${userId}:${examId}`;
    await this.client.del(key);
  }

  async markDirty(userId: number, examId: number) {
    await this.client.sadd('dirty_exams', `${userId}:${examId}`);
  }
}
