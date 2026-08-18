import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, OneToMany, CreateDateColumn } from 'typeorm';
import { User } from './user.entity';
import { Exam } from './exam.entity';
import { Answer } from './answer.entity';

@Entity('submissions')
export class Submission {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'user_id' })
  user_id: number;

  @Column({ name: 'exam_id' })
  exam_id: number;

  @Column({ name: 'final_score', nullable: true })
  final_score: number;

  @CreateDateColumn({ name: 'submitted_at' })
  submitted_at: Date;

  @ManyToOne(() => User, user => user.submissions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @ManyToOne(() => Exam, exam => exam.submissions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'exam_id' })
  exam: Exam;

  @OneToMany(() => Answer, answer => answer.submission)
  answers: Answer[];
}
