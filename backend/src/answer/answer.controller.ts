import { Controller, Post, Body, Req, UseGuards } from '@nestjs/common';
import { AnswerService } from './answer.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('answer')
export class AnswerController {
  constructor(private readonly answerService: AnswerService) {}

  @UseGuards(JwtAuthGuard)
  @Post('save-answer')
  async saveAnswer(@Req() req, @Body() body: { examId: number; answers: Record<string, string> }) {
    const userId = req.user.userId;
    return this.answerService.saveAnswerToRedis(userId, body.examId, body.answers);
  }
}
