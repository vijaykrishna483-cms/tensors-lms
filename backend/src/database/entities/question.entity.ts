import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn } from 'typeorm';
import { Exam } from './exam.entity';

@Entity('questions')
export class Question {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'exam_id' })
  exam_id: number;

  @Column('text')
  question_text: string;

  @Column('jsonb')
  options: any;

  @Column()
  correct_answer: string;

  @Column({ nullable: true, default: null })
  image_url: string | null;

  @ManyToOne(() => Exam, exam => exam.questions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'exam_id' })
  exam: Exam;
}
