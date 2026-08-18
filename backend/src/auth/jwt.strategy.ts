import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private redisService: RedisService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: 'super_secret_jwt_key', // same as in module
      passReqToCallback: true,
    });
  }

  async validate(req: any, payload: any) {
    // Optional: check redis token exists and matches to prevent multiple logins
    const token = req.headers.authorization?.replace('Bearer ', '');
    const validToken = await this.redisService.client.get(`session:${payload.sub}`);
    
    if (validToken !== token) {
        throw new UnauthorizedException('Session expired or logged in from another device');
    }
    
    return { userId: payload.sub, email: payload.email, role: payload.role };
  }
}
