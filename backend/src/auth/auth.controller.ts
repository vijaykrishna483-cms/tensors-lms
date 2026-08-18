import {
  Controller, Post, Get, Body, UnauthorizedException,
  HttpCode, HttpStatus, UseGuards, Req,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @HttpCode(HttpStatus.OK)
  @Post('login')
  async login(@Body() body: { email: string; password: string }) {
    const user = await this.authService.validateUser(body.email, body.password);
    if (!user) throw new UnauthorizedException('Invalid credentials');
    return this.authService.login(user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('student-login')
  async studentLogin(@Body() body: { email: string; access_code: string }) {
    const user = await this.authService.validateStudentByCode(body.email, body.access_code);
    if (!user) throw new UnauthorizedException('Invalid email or access code');
    return this.authService.login(user);
  }

  @Post('register')
  async register(@Body() body: { name: string; email: string; password: string; role?: string }) {
    return this.authService.register(body.name, body.email, body.password, body.role);
  }

  @Post('request-otp')
  async requestOtp(@Body() body: { name: string; email: string; phone: string; institution?: string }) {
    return this.authService.requestRegistrationOtp(body.name, body.email, body.phone, body.institution);
  }

  @Post('verify-otp')
  async verifyOtp(@Body() body: { email: string; phone: string; otp: string }) {
    return { message: 'Verification successful (OTP bypassed)' };
  }

  @UseGuards(JwtAuthGuard)
  @Get('profile')
  async getProfile(@Req() req) {
    return this.authService.getProfile(req.user.userId);
  }
}

