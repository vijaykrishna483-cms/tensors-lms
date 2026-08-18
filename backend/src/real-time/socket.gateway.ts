import { 
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Exam } from '../database/entities/exam.entity';
import { TimerService } from '../timer/timer.service';
import { RedisService } from '../redis/redis.service';

@WebSocketGateway({ cors: { origin: '*' } })
export class SocketGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;
  
  private logger = new Logger('SocketGateway');

  constructor(
    private readonly timerService: TimerService,
    private readonly redisService: RedisService,
    private readonly jwtService: JwtService,
    @InjectRepository(Exam)
    private readonly examRepository: Repository<Exam>,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const token = client.handshake.auth.token || client.handshake.headers['authorization'];
      if (!token) {
        client.disconnect();
        return;
      }
      
      const payload = this.jwtService.verify(token.replace('Bearer ', ''), {
        secret: 'super_secret_jwt_key', // shared secret
      });
      
      client.data.user = payload; // { email, sub: userId }
      this.logger.log(`Client connected: ${client.id} (User ID: ${payload.sub})`);

      // Optionally join a room based on userId for force submits
      client.join(`user_${payload.sub}`);

    } catch (e) {
      this.logger.error(`Connection error for client ${client.id}`, e.message);
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage('sync_timer')
  async handleSyncTimer(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { examId: number }
  ) {
    const userId = client.data.user?.sub;
    if (!userId) return;

    try {
      const examId = payload.examId;
      const exam = await this.examRepository.findOne({ where: { id: examId }});
      if (!exam) return;

      const remainingTime = await this.timerService.getRemainingTime(userId, examId, exam.duration);
      
      if (remainingTime <= 0) {
        // Emit event to client to force submit immediately
        client.emit('force_submit', { examId, message: 'Time is up!' });
      } else {
        client.emit('timer_update', { examId, remainingTimeStr: remainingTime });
      }
    } catch (err) {
      this.logger.error('Error syncing timer', err.message);
    }
  }
}
