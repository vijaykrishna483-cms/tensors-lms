import { Entity, PrimaryGeneratedColumn, Column, OneToMany, CreateDateColumn } from 'typeorm';
import { Question } from './question.entity';
import { Submission } from './submission.entity';

@Entity('exams')
export class Exam {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  title: string;

  @Column({ nullable: true })
  description: string;

  // Duration in minutes
  @Column()
  duration: number;

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @OneToMany(() => Question, question => question.exam)
  questions: Question[];

  @OneToMany(() => Submission, submission => submission.exam)
  submissions: Submission[];
}
