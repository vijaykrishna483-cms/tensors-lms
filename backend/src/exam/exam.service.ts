import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Exam } from '../database/entities/exam.entity';
import { Question } from '../database/entities/question.entity';
import { Submission } from '../database/entities/submission.entity';
import { Answer } from '../database/entities/answer.entity';
import { Violation } from '../database/entities/violation.entity';
import { QuestionFlag } from '../database/entities/question-flag.entity';
import { TimerService } from '../timer/timer.service';
import { RedisService } from '../redis/redis.service';
import { SocketGateway } from '../real-time/socket.gateway';

@Injectable()
export class ExamService {
  constructor(
    @InjectRepository(Exam)
    private readonly examRepository: Repository<Exam>,
    @InjectRepository(Question)
    private readonly questionRepository: Repository<Question>,
    @InjectRepository(Submission)
    private readonly submissionRepository: Repository<Submission>,
    @InjectRepository(Answer)
    private readonly answerRepository: Repository<Answer>,
    @InjectRepository(Violation)
    private readonly violationRepository: Repository<Violation>,
    @InjectRepository(QuestionFlag)
    private readonly questionFlagRepository: Repository<QuestionFlag>,
    private readonly timerService: TimerService,
    private readonly redisService: RedisService,
    private readonly socketGateway: SocketGateway,
  ) {}

  async toggleFlag(userId: number, examId: number, questionId: number) {
    const existing = await this.questionFlagRepository.findOne({
      where: { user_id: userId, exam_id: examId, question_id: questionId }
    });
    
    if (existing) {
      await this.questionFlagRepository.remove(existing);
      return { flagged: false };
    } else {
      const flag = this.questionFlagRepository.create({
        user_id: userId,
        exam_id: examId,
        question_id: questionId
      });
      await this.questionFlagRepository.save(flag);
      return { flagged: true };
    }
  }

  async startExam(userId: number, examId: number) {
    const exam = await this.examRepository.findOne({ where: { id: examId } });
    if (!exam) {
      throw new NotFoundException('Exam not found');
    }

    /*
    const user = await this.submissionRepository.manager.findOne('users', { where: { id: userId } }) as any;
    if (user.has_completed_exam) {
      throw new BadRequestException('You have already completed your attempt for this assessment.');
    }
    */

    // Mark as active
    await this.submissionRepository.manager.update('users', { id: userId }, { is_exam_active: true });

    // Look for an existing ONGOING submission (no score yet)
    let submission = await this.submissionRepository.findOne({
      where: { user_id: userId, exam_id: examId, final_score: null as any },
      order: { id: 'DESC' }
    });


    if (!submission) {
      // Create new one only if no active one exists
      try {
        submission = this.submissionRepository.create({ 
          user_id: userId, 
          exam_id: examId,
          submitted_at: new Date() // Force fresh timestamp
        });
        submission = await this.submissionRepository.save(submission);
      } catch (err) {
        // In case of parallel inserts, try to find it again
        submission = await this.submissionRepository.findOne({
          where: { user_id: userId, exam_id: examId, final_score: null as any },
          order: { id: 'DESC' }
        });
        if (!submission) throw err;
      }
    }

    await this.timerService.startTimer(userId, examId, exam.duration);

    // Load any existing answers from database
    const dbAnswers = await this.answerRepository.find({ where: { submission_id: submission.id } });
    const existingAnswers: Record<string, string> = {};
    dbAnswers.forEach(ans => {
      existingAnswers[ans.question_id] = ans.selected_option;
    });

    // Merge with any answers still pending in Redis
    try {
      const state = await this.redisService.getExamState(userId, examId);
      if (state?.answers) {
        Object.assign(existingAnswers, state.answers);
      }
    } catch {}

    return {
      message: 'Exam started',
      submissionId: submission.id,
      duration: exam.duration,
      answers: existingAnswers,
    };
  }

  async getQuestions(examId: number, page: number = 1, limit: number = 10) {
    const [questions, total] = await this.questionRepository.findAndCount({
      where: { exam_id: examId },
      skip: (page - 1) * limit,
      take: limit,
      select: ['id', 'question_text', 'options', 'exam_id', 'image_url'],
    });

    return {
      data: questions,
      total,
      page,
      lastPage: Math.ceil(total / limit),
    };
  }

  async finishExamForce(userId: number, examId: number) {
    const submission = await this.submissionRepository.findOne({
      where: { user_id: userId, exam_id: examId, final_score: null as any },
      order: { id: 'DESC' }
    });

    if (!submission) {
      // If we can't find an active one, check if there's any last scored one for confirmation message
      const last = await this.submissionRepository.findOne({
        where: { user_id: userId, exam_id: examId },
        order: { id: 'DESC' }
      });
      if (last) return { message: 'Exam already submitted', score: last.final_score };
      throw new NotFoundException('Submission not found');
    }


    // Pull answers from Redis if available
    let redisAnswers: Record<string, string> = {};
    try {
      const state = await this.redisService.getExamState(userId, examId);
      if (state?.answers) redisAnswers = state.answers;
    } catch {}

    // Calculate score against correct answers
    if (Object.keys(redisAnswers).length > 0) {
      const questionIds = Object.keys(redisAnswers).map(Number);
      const questions = await this.questionRepository.findByIds(questionIds);
      let score = 0;
      for (const q of questions) {
        const userAnswer = redisAnswers[q.id];
        if (userAnswer === q.correct_answer) {
          score += 4;
        } else if (userAnswer != null && userAnswer !== '') {
          score -= 1;
        }
      }
      submission.final_score = score;

      // Clear existing DB answers so we don't duplicate on re-submit
      await this.answerRepository.delete({ submission_id: submission.id });

      // Persist answers to DB
      const answerEntities = questions.map(q =>
        this.answerRepository.create({
          submission_id: submission.id,
          question_id: q.id,
          selected_option: redisAnswers[q.id],
        }),
      );
      await this.answerRepository.save(answerEntities);

      // Clear redis cache
      await this.redisService.clearExamState(userId, examId);
    }

    await this.submissionRepository.save(submission);

    // Update user status to prevent more attempts
    await this.submissionRepository.manager.update('users', { id: userId }, { is_exam_active: false });

    return {
      message: 'Exam submitted successfully',
      score: submission.final_score,
      submissionId: submission.id,
    };
  }

  async reportViolation(userId: number, type: string, snapshot_url?: string) {
    // Proctoring disabled by user request
    return { warnings: 0, paused: false };
  }

  async getRecentSubmissions(userId: number) {
    return this.submissionRepository.find({
      where: { user_id: userId },
      relations: ['exam'],
      order: { submitted_at: 'DESC' },
    });
  }

  async getSubmissionAnalysis(userId: number, submissionId: number) {
    const submission = await this.submissionRepository.findOne({
      where: { id: submissionId, user_id: userId },
      relations: ['exam', 'answers', 'answers.question'],
    });

    if (!submission) throw new NotFoundException('Submission not found');

    const analysis = submission.answers.map(ans => ({
      questionId: ans.question_id,
      questionText: ans.question.question_text,
      options: ans.question.options,
      selectedOption: ans.selected_option,
      correctOption: ans.question.correct_answer,
      isCorrect: ans.selected_option === ans.question.correct_answer,
      imageUrl: ans.question.image_url,
    }));

    return {
      submission,
      analysis,
    };
  }

}
