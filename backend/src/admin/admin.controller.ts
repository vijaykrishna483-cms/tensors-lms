import {
  Controller, Get, Post, Put, Delete, Patch,
  Param, Body, Query, UseGuards, ParseIntPipe,
  UseInterceptors, UploadedFile, BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminGuard } from './admin.guard';
import { diskStorage } from 'multer';
import { extname, join } from 'path';
import * as fs from 'fs';

// Ensure uploads dir exists
const uploadsDir = join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const multerStorage = diskStorage({
  destination: uploadsDir,
  filename: (_req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, `q-${unique}${extname(file.originalname)}`);
  },
});

@UseGuards(JwtAuthGuard, AdminGuard)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  // Dashboard stats
  @Get('stats')
  getStats() {
    return this.adminService.getDashboardStats();
  }

  // ── EXAMS ──────────────────────────
  @Get('exams')
  getAllExams() {
    return this.adminService.getAllExams();
  }

  @Get('exams/:id')
  getExam(@Param('id', ParseIntPipe) id: number) {
    return this.adminService.getExamById(id);
  }

  @Post('exams')
  createExam(@Body() body: { title: string; description?: string; duration: number; is_active?: boolean }) {
    return this.adminService.createExam(body);
  }

  @Put('exams/:id')
  updateExam(@Param('id', ParseIntPipe) id: number, @Body() body: any) {
    return this.adminService.updateExam(id, body);
  }

  @Delete('exams/:id')
  deleteExam(@Param('id', ParseIntPipe) id: number) {
    return this.adminService.deleteExam(id);
  }

  // ── QUESTIONS ───────────────────────
  @Get('exams/:examId/questions')
  getQuestions(@Param('examId', ParseIntPipe) examId: number) {
    return this.adminService.getQuestionsByExam(examId);
  }

  @Post('questions')
  createQuestion(
    @Body() body: { exam_id: number; question_text: string; options: Record<string, string>; correct_answer: string; image_url?: string },
  ) {
    return this.adminService.createQuestion(body);
  }

  @Post('exams/:examId/questions/bulk')
  bulkCreateQuestions(
    @Param('examId', ParseIntPipe) examId: number,
    @Body() body: { questions: Array<{ question_text: string; options: Record<string, string>; correct_answer: string }> },
  ) {
    return this.adminService.bulkCreateQuestions(examId, body.questions);
  }

  @Put('questions/:id')
  updateQuestion(@Param('id', ParseIntPipe) id: number, @Body() body: any) {
    return this.adminService.updateQuestion(id, body);
  }

  @Delete('questions/:id')
  deleteQuestion(@Param('id', ParseIntPipe) id: number) {
    return this.adminService.deleteQuestion(id);
  }

  // ── IMAGE UPLOAD ─────────────────────
  @Post('upload-image')
  @UseInterceptors(FileInterceptor('image', { storage: multerStorage }))
  uploadImage(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('No file provided');
    const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml'];
    if (!allowedTypes.includes(file.mimetype)) {
      fs.unlinkSync(file.path);
      throw new BadRequestException('Only image files are allowed');
    }
    return { url: `/uploads/${file.filename}` };
  }

  // ── USERS ───────────────────────────
  @Get('users')
  getAllUsers() {
    return this.adminService.getAllUsers();
  }

  @Get('users/:id')
  getUser(@Param('id', ParseIntPipe) id: number) {
    return this.adminService.getUserById(id);
  }

  @Put('users/:id')
  updateUser(@Param('id', ParseIntPipe) id: number, @Body() body: { name?: string; email?: string; role?: string }) {
    return this.adminService.updateUser(id, body);
  }

  @Delete('users/:id')
  deleteUser(@Param('id', ParseIntPipe) id: number) {
    return this.adminService.deleteUser(id);
  }

  @Post('users/student')
  addStudent(@Body() body: { name: string; email: string }) {
    return this.adminService.addStudent(body);
  }

  @Post('users/bulk-upload')
  @UseInterceptors(FileInterceptor('file', { storage: multerStorage }))
  async bulkUploadStudents(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('No file provided');
    
    const content = fs.readFileSync(file.path, 'utf8');
    fs.unlinkSync(file.path);

    const lines = content.split(/\r?\n/).filter(line => line.trim() !== '');
    const students: Array<{ name: string; email: string }> = [];

    // Skip header if it's there
    const startIdx = (lines[0].toLowerCase().includes('name') || lines[0].toLowerCase().includes('email')) ? 1 : 0;

    for (let i = startIdx; i < lines.length; i++) {
      const parts = lines[i].split(',').map(p => p.trim());
      if (parts.length >= 2) {
        students.push({ name: parts[0], email: parts[1] });
      }
    }

    if (students.length === 0) throw new BadRequestException('No valid students found in CSV (Format: Name, Email)');

    return this.adminService.bulkAddStudents(students);
  }

  @Post('users/:id/regenerate-code')
  regenerateAccessCode(@Param('id', ParseIntPipe) id: number) {
    return this.adminService.regenerateAccessCode(id);
  }

  @Post('users/:id/reset-attempt')
  resetAttempt(@Param('id', ParseIntPipe) id: number) {
    return this.adminService.resetUserAttempt(id);
  }

  // ── MONITORING / SUBMISSIONS ─────────
  @Get('submissions')
  getAllSubmissions(@Query('examId') examId?: string) {
    return this.adminService.getAllSubmissions(examId ? parseInt(examId) : undefined);
  }

  @Get('submissions/:id')
  getSubmissionDetail(@Param('id', ParseIntPipe) id: number) {
    return this.adminService.getSubmissionDetail(id);
  }

  @Patch('submissions/:id/score')
  overrideScore(@Param('id', ParseIntPipe) id: number, @Body() body: { score: number }) {
    return this.adminService.overrideScore(id, body.score);
  }

  @Post('submissions/:id/calculate')
  forceCalculateScore(@Param('id', ParseIntPipe) id: number) {
    return this.adminService.forceCalculateScore(id);
  }

  @Post('submissions/bulk-calculate')
  bulkCalculateScores(@Query('examId') examId?: string) {
    return this.adminService.bulkForceCalculateScores(examId ? parseInt(examId) : undefined);
  }

  // ── LIVE MONITORING ──────────────────
  @Get('violations')
  getRecentViolations() {
    return this.adminService.getRecentViolations();
  }

  @Delete('violations')
  clearAllViolations() {
    return this.adminService.clearAllViolations();
  }

  @Get('question-flags')
  getQuestionFlags() {
    return this.adminService.getQuestionFlags();
  }
}
