import {
  Injectable, NotFoundException, BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Exam } from '../database/entities/exam.entity';
import { Question } from '../database/entities/question.entity';
import { Submission } from '../database/entities/submission.entity';
import { User } from '../database/entities/user.entity';
import { Violation } from '../database/entities/violation.entity';
import { Answer } from '../database/entities/answer.entity';
import { QuestionFlag } from '../database/entities/question-flag.entity';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(Exam)
    private examRepo: Repository<Exam>,
    @InjectRepository(Question)
    private questionRepo: Repository<Question>,
    @InjectRepository(Submission)
    private submissionRepo: Repository<Submission>,
    @InjectRepository(User)
    private userRepo: Repository<User>,
    @InjectRepository(Violation)
    private violationRepo: Repository<Violation>,
    @InjectRepository(Answer)
    private answerRepo: Repository<Answer>,
    @InjectRepository(QuestionFlag)
    private questionFlagRepo: Repository<QuestionFlag>,
    private redisService: RedisService,
  ) {}

  async getQuestionFlags() {
    return this.questionFlagRepo.find({
      relations: ['user', 'question', 'exam'],
      order: { created_at: 'DESC' }
    });
  }

  async getRecentViolations() {
    return this.violationRepo.find({
      order: { created_at: 'DESC' },
      take: 20,
      relations: ['user']
    });
  }

  async clearAllViolations() {
    await this.violationRepo.clear();
    return { message: 'Violations cleared successfully' };
  }

  // ── DASHBOARD STATS ──────────────────────────────────────────────────────
  async getDashboardStats() {
    const [totalExams, totalQuestions, totalUsers, totalSubmissions] = await Promise.all([
      this.examRepo.count(),
      this.questionRepo.count(),
      this.userRepo.count({ where: { role: 'student' } }),
      this.submissionRepo.count(),
    ]);

    const completedSubmissions = await this.submissionRepo.count({
      where: { final_score: undefined as any },
    });

    const recentSubmissions = await this.submissionRepo.find({
      order: { submitted_at: 'DESC' },
      take: 5,
      relations: ['user', 'exam'],
    });

    const avgScoreResult = await this.submissionRepo
      .createQueryBuilder('s')
      .select('AVG(s.final_score)', 'avg')
      .where('s.final_score IS NOT NULL')
      .getRawOne();

    return {
      totalExams,
      totalQuestions,
      totalUsers,
      totalSubmissions,
      avgScore: parseFloat(avgScoreResult?.avg) || 0,
      recentSubmissions,
    };
  }

  // ── EXAM CRUD ─────────────────────────────────────────────────────────────
  async getAllExams() {
    const exams = await this.examRepo.find({ order: { created_at: 'DESC' } });
    // attach question count
    const result = await Promise.all(
      exams.map(async (exam) => ({
        ...exam,
        questionCount: await this.questionRepo.count({ where: { exam_id: exam.id } }),
        submissionCount: await this.submissionRepo.count({ where: { exam_id: exam.id } }),
      })),
    );
    return result;
  }

  async getExamById(id: number) {
    const exam = await this.examRepo.findOne({ where: { id } });
    if (!exam) throw new NotFoundException('Exam not found');
    return exam;
  }

  async createExam(data: { title: string; description?: string; duration: number; is_active?: boolean }) {
    const exam = this.examRepo.create(data);
    return this.examRepo.save(exam);
  }

  async updateExam(id: number, data: Partial<Exam>) {
    const exam = await this.getExamById(id);
    Object.assign(exam, data);
    return this.examRepo.save(exam);
  }

  async deleteExam(id: number) {
    const exam = await this.getExamById(id);
    await this.examRepo.remove(exam);
    return { message: 'Exam deleted successfully' };
  }

  // ── QUESTION CRUD ─────────────────────────────────────────────────────────
  async getQuestionsByExam(examId: number) {
    return this.questionRepo.find({ where: { exam_id: examId }, order: { id: 'ASC' } });
  }

  async getQuestionById(id: number) {
    const q = await this.questionRepo.findOne({ where: { id } });
    if (!q) throw new NotFoundException('Question not found');
    return q;
  }

  async createQuestion(data: {
    exam_id: number;
    question_text: string;
    options: Record<string, string>;
    correct_answer: string;
  }) {
    if (!data.exam_id) throw new BadRequestException('exam_id is required');
    await this.getExamById(data.exam_id); // verify exam exists
    const q = this.questionRepo.create(data);
    return this.questionRepo.save(q);
  }

  async bulkCreateQuestions(examId: number, questions: Array<{
    question_text: string;
    options: Record<string, string>;
    correct_answer: string;
  }>) {
    await this.getExamById(examId);
    const entities = questions.map(q => this.questionRepo.create({ ...q, exam_id: examId }));
    return this.questionRepo.save(entities);
  }

  async updateQuestion(id: number, data: Partial<Question>) {
    const q = await this.getQuestionById(id);
    Object.assign(q, data);
    return this.questionRepo.save(q);
  }

  async deleteQuestion(id: number) {
    const q = await this.getQuestionById(id);
    await this.questionRepo.remove(q);
    return { message: 'Question deleted successfully' };
  }

  // ── USER MANAGEMENT ───────────────────────────────────────────────────────
  async getAllUsers() {
    const users = await this.userRepo.find({ order: { created_at: 'DESC' } });
    return users.map(({ password: _, ...rest }) => rest);
  }

  async getUserById(id: number) {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    const { password: _, ...rest } = user;
    return rest;
  }

  async updateUser(id: number, data: { name?: string; email?: string; role?: string }) {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    Object.assign(user, data);
    const saved = await this.userRepo.save(user);
    const { password: _, ...rest } = saved;
    return rest;
  }

  async deleteUser(id: number) {
    const user = await this.userRepo.findOne({ where: { id }, relations: ['submissions'] });
    if (!user) throw new NotFoundException('User not found');

    // Manually delete answers for all submissions of this user
    if (user.submissions) {
      for (const sub of user.submissions) {
        await this.answerRepo.delete({ submission_id: sub.id });
      }
    }

    // Now delete submissions and violations
    await this.violationRepo.delete({ user_id: id });
    await this.submissionRepo.delete({ user_id: id });

    await this.userRepo.remove(user);
    return { message: 'User deleted successfully' };
  }

  private generateAccessCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // unambiguous chars
    let code = '';
    for (let i = 0; i < 8; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  async addStudent(data: { name: string; email: string }) {
    const existing = await this.userRepo.findOne({ where: { email: data.email } });
    if (existing) throw new BadRequestException('Email already registered');

    // Generate unique access code
    let access_code: string;
    let tries = 0;
    do {
      access_code = this.generateAccessCode();
      const dup = await this.userRepo.findOne({ where: { access_code } });
      if (!dup) break;
      tries++;
    } while (tries < 10);

    const user = this.userRepo.create({
      name: data.name,
      email: data.email,
      role: 'student',
      access_code,
    });
    const saved = await this.userRepo.save(user);
    const { password: _, ...rest } = saved;
    return rest;
  }

  async bulkAddStudents(students: Array<{ name: string; email: string }>) {
    const results = {
      success: 0,
      failed: 0,
      errors: [] as string[],
    };

    for (const student of students) {
      try {
        await this.addStudent(student);
        results.success++;
      } catch (err) {
        results.failed++;
        results.errors.push(`Failed for ${student.email}: ${err.message}`);
      }
    }

    return results;
  }

  async regenerateAccessCode(id: number) {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');

    let access_code: string;
    let tries = 0;
    do {
      access_code = this.generateAccessCode();
      const dup = await this.userRepo.findOne({ where: { access_code } });
      if (!dup) break;
      tries++;
    } while (tries < 10);

    user.access_code = access_code;
    const saved = await this.userRepo.save(user);
    const { password: _, ...rest } = saved;
    return rest;
  }

  // ── MONITORING / SUBMISSIONS ──────────────────────────────────────────────
  async getAllSubmissions(examId?: number) {
    const where: any = examId ? { exam_id: examId } : {};
    return this.submissionRepo.find({
      where,
      relations: ['user', 'exam'],
      order: { submitted_at: 'DESC' },
    });
  }

  async getSubmissionDetail(id: number) {
    const sub = await this.submissionRepo.findOne({
      where: { id },
      relations: ['user', 'exam', 'answers', 'answers.question'],
    });
    if (!sub) throw new NotFoundException('Submission not found');
    return sub;
  }

  async overrideScore(submissionId: number, score: number) {
    const sub = await this.submissionRepo.findOne({ where: { id: submissionId } });
    if (!sub) throw new NotFoundException('Submission not found');
    sub.final_score = score;
    return this.submissionRepo.save(sub);
  }

  async resetUserAttempt(userId: number) {
    const user = await this.userRepo.findOne({ where: { id: userId }, relations: ['submissions'] });
    if (!user) throw new NotFoundException('User not found');

    user.warning_count = 0;
    user.is_exam_active = false;
    user.has_completed_exam = false;
    
    // Un-submit the latest submission instead of wiping it
    if (user.submissions && user.submissions.length > 0) {
      // Sort by descending ID to find the latest
      const sortedSubmissions = user.submissions.sort((a, b) => b.id - a.id);
      const latest = sortedSubmissions[0];
      if (latest.final_score !== undefined && latest.final_score !== null) {
        latest.final_score = undefined as any; // Trick to set to null/undefined without strictly typing it 
        await this.submissionRepo.update(latest.id, { final_score: null as any });
      }
    }
    
    // Clear their violation logs so they start with 0 warnings
    await this.violationRepo.delete({ user_id: userId });
    
    return this.userRepo.save(user);
  }

  async forceCalculateScore(submissionId: number) {
    const submission = await this.submissionRepo.findOne({ where: { id: submissionId } });
    if (!submission) throw new NotFoundException('Submission not found');
    
    let answers: Record<string, string> = {};
    
    try {
      const state = await this.redisService.getExamState(submission.user_id, submission.exam_id);
      if (state && state.answers) answers = state.answers;
    } catch {}

    // If still no answers, check if they exist in DB
    if (Object.keys(answers).length === 0) {
      const dbAnswers = await this.answerRepo.find({ where: { submission_id: submission.id } });
      dbAnswers.forEach(a => answers[a.question_id] = a.selected_option);
    }

    let score = 0;
    const questionIds = Object.keys(answers).map(Number);
    if (questionIds.length > 0) {
      const questions = await this.questionRepo.findByIds(questionIds);
      
      for (const q of questions) {
        const userAnswer = answers[q.id];
        if (userAnswer === q.correct_answer) {
          score += 4;
        } else if (userAnswer != null && userAnswer !== '') {
          score -= 1;
        }
      }

      await this.answerRepo.delete({ submission_id: submission.id });
      const answerEntities = questions.map(q =>
        this.answerRepo.create({
          submission_id: submission.id,
          question_id: q.id,
          selected_option: answers[q.id],
        }),
      );
      await this.answerRepo.save(answerEntities);
    }

    submission.final_score = score;
    await this.submissionRepo.save(submission);

    await this.userRepo.update(submission.user_id, { is_exam_active: false, has_completed_exam: true });

    try {
      await this.redisService.clearExamState(submission.user_id, submission.exam_id);
    } catch {}

    return { message: 'Score calculated successfully', score };
  }

  async bulkForceCalculateScores(examId?: number) {
    const where: any = { final_score: null as any };
    if (examId) where.exam_id = examId;

    const pending = await this.submissionRepo.find({ where });
    const results = { success: 0, failed: 0 };

    for (const sub of pending) {
      try {
        await this.forceCalculateScore(sub.id);
        results.success++;
      } catch (err) {
        results.failed++;
      }
    }

    return { 
      message: `Processed ${pending.length} submissions`, 
      ...results 
    };
  }
}
