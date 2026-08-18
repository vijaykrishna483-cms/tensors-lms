import { Injectable, UnauthorizedException, ConflictException, OnApplicationBootstrap } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../database/entities/user.entity';
import * as bcrypt from 'bcrypt';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class AuthService implements OnApplicationBootstrap {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly jwtService: JwtService,
    private readonly redisService: RedisService,
  ) {}

  // Removed sendEmailOtp because of SMTP port blocks in production environment

  async onApplicationBootstrap() {
    const adminEmail = 'tensorsofficial@gmail.com';
    const adminPassword = 'Tensors@Admin2026!'; // Keep this secret!
    
    try {
      const existing = await this.userRepository.findOne({ where: { email: adminEmail } });
      if (!existing) {
        const hashedPassword = await bcrypt.hash(adminPassword, 10);
        const adminUser = this.userRepository.create({
          name: 'Master Admin',
          email: adminEmail,
          password: hashedPassword,
          role: 'admin' // Force the admin role
        });
        await this.userRepository.save(adminUser);
        console.log('✅ Master Admin account successfully injected into Database.');
      }
    } catch (err) {
      console.error('Failed to inject Master Admin account', err);
    }

    console.log('✅ Auth System Loaded (OTP System Disabled per request)');
  }

  private async generateAccessCode(): Promise<string> {
    let accessCode = '';
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let isUnique = false;
    while (!isUnique) {
      accessCode = '';
      for (let i = 0; i < 8; i++) {
        accessCode += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      const existing = await this.userRepository.findOne({ where: { access_code: accessCode } });
      if (!existing) isUnique = true;
    }
    return accessCode;
  }

  async register(name: string, email: string, password: string, role: string = 'student') {
    const existing = await this.userRepository.findOne({ where: { email } });
    if (existing) throw new ConflictException('Email already registered');

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = this.userRepository.create({ name, email, password: hashedPassword, role });
    
    if (role === 'student') {
      user.access_code = await this.generateAccessCode();
    }

    const saved = await this.userRepository.save(user);
    const { password: _, ...result } = saved;
    return result;
  }

  async requestRegistrationOtp(name: string, email: string, phoneNumber: string, institution?: string) {
    let user = await this.userRepository.findOne({ 
      where: [
        { email },
        { phone_number: phoneNumber }
      ] 
    });

    if (user && user.access_code) {
      return { 
        message: 'You are already registered.',
        access_code: user.access_code 
      };
    }

    const accessCode = await this.generateAccessCode();

    if (!user) {
      user = this.userRepository.create({ 
        name, 
        email, 
        phone_number: phoneNumber, 
        institution,
        role: 'student' 
      });
    } else {
      user.name = name;
      user.institution = institution;
    }

    user.access_code = accessCode;
    await this.userRepository.save(user);

    return { 
      message: 'Registration successful', 
      access_code: accessCode,
      name: user.name
    };
  }

  async validateUser(email: string, pass: string): Promise<any> {
    const user = await this.userRepository.findOne({ where: { email } });
    if (!user) return null;

    if (!user.password) {
      const { password: _, ...result } = user;
      return result;
    }

    const valid = await bcrypt.compare(pass, user.password);
    if (!valid) return null;

    const { password: _, ...result } = user;
    return result;
  }

  async validateStudentByCode(email: string, accessCode: string): Promise<any> {
    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = accessCode.trim().toUpperCase();

    const user = await this.userRepository.findOne({ where: { email: cleanEmail } });
    if (!user) return null;
    if (!user.access_code) return null;
    
    // Case-insensitive comparison and trimmed
    if (user.access_code.trim().toUpperCase() !== cleanCode) return null;

    const { password: _, ...result } = user;
    return result;
  }

  async login(user: any) {
    const payload = { email: user.email, sub: user.id, role: user.role };
    const access_token = this.jwtService.sign(payload);

    await this.redisService.saveUserSession(user.id, access_token);

    return {
      access_token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    };
  }

  async getProfile(userId: number) {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();
    const { password: _, ...result } = user;
    return result;
  }
}
