import { Controller, Post, Get, Param, Query, Req, UseGuards, Body } from '@nestjs/common';
import { ExamService } from './exam.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Exam } from '../database/entities/exam.entity';
import { Question } from '../database/entities/question.entity';
import { Submission } from '../database/entities/submission.entity';

@UseGuards(JwtAuthGuard)
@Controller('exam')
export class ExamController {
  constructor(
    private readonly examService: ExamService,
    @InjectRepository(Exam) private readonly examRepo: Repository<Exam>,
    @InjectRepository(Question) private readonly questionRepo: Repository<Question>,
    @InjectRepository(Submission) private readonly submissionRepo: Repository<Submission>,
  ) {}

  @Get()
  async listExams(@Req() req) {
    const userId = req.user?.userId;
    const exams = await this.examRepo.find({
      where: { is_active: true },
      order: { created_at: 'DESC' },
    });
    const result = await Promise.all(
      exams.map(async (exam) => {
        // Only count user's own submissions if it's for the student dashboard
        const submissionCount = await this.submissionRepo.count({ 
          where: { 
            exam_id: exam.id, 
            user_id: userId // filter by user
          } 
        });

        return {
          ...exam,
          questionCount: await this.questionRepo.count({ where: { exam_id: exam.id } }),
          submissionCount,
        };
      }),
    );
    return result;
  }

  @Post(':id/start')
  async startExam(@Req() req, @Param('id') examId: number) {
    const userId = req.user.userId;
    return this.examService.startExam(userId, examId);
  }

  @Get(':id/questions')
  async getQuestions(
    @Param('id') examId: number,
    @Query('page') page: string,
    @Query('limit') limit: string,
  ) {
    return this.examService.getQuestions(
      examId,
      parseInt(page) || 1,
      parseInt(limit) || 10,
    );
  }

  @Post(':id/submit')
  async submitExam(@Req() req, @Param('id') examId: number) {
    const userId = req.user.userId;
    return this.examService.finishExamForce(userId, examId);
  }

  @Post(':id/questions/:questionId/toggle-flag')
  async toggleFlag(
    @Req() req,
    @Param('id') examId: number,
    @Param('questionId') questionId: number,
  ) {
    const userId = req.user.userId;
    return this.examService.toggleFlag(userId, examId, questionId);
  }

  @Post('violation')
  async reportViolation(
    @Req() req, 
    @Body() body: { type: string; snapshot?: string }
  ) {
    const userId = req.user.userId;
    return this.examService.reportViolation(userId, body.type || 'TAB_SWITCH', body.snapshot);
  }

  @Get('recent-submissions')
  async getRecentSubmissions(@Req() req) {
    const userId = req.user.userId;
    return this.examService.getRecentSubmissions(userId);
  }

  @Get('submissions/:id/analysis')
  async getSubmissionAnalysis(@Req() req, @Param('id') submissionId: number) {
    const userId = req.user.userId;
    return this.examService.getSubmissionAnalysis(userId, submissionId);
  }
}
