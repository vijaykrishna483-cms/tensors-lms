import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { User } from './user.entity';

@Entity('violations')
export class Violation {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  user_id: number;

  @Column()
  exam_id: number;

  @Column()
  type: string; // 'MULTIPLE_FACES', 'NO_FACE', 'AUDIO_SPIKE', 'TAB_SWITCH', 'COPY_PASTE'

  @Column({ type: 'text', nullable: true })
  snapshot_url: string; // Base64 or URL

  @CreateDateColumn()
  created_at: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;
}
