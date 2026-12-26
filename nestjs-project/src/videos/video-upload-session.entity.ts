import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Video } from './video.entity';

@Entity('video_upload_sessions')
@Index('UQ_upload_channel_idempotency', ['channel_id', 'idempotency_key'], {
  unique: true,
})
@Index('UQ_upload_active_video', ['video_id'], {
  unique: true,
  where: "status IN ('initiated', 'completing')",
})
@Check(
  'CHK_upload_size',
  '"declared_size_bytes" > 0 AND "declared_size_bytes" <= 10000000000',
)
export class VideoUploadSession {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'uuid' }) video_id: string;
  @Column({ type: 'uuid' }) channel_id: string;
  @Column({ type: 'text', unique: true }) object_key: string;
  @Column({ type: 'text' }) storage_upload_id: string;
  @Column({ type: 'text' }) idempotency_key: string;
  @Column({ type: 'bigint' }) declared_size_bytes: string;
  @Column({
    type: 'enum',
    enum: ['initiated', 'completing', 'completed', 'cancelled', 'expired'],
    default: 'initiated',
  })
  status: 'initiated' | 'completing' | 'completed' | 'cancelled' | 'expired';
  @Column({ type: 'timestamptz' }) expires_at: Date;
  @CreateDateColumn({ type: 'timestamptz' }) created_at: Date;
  @UpdateDateColumn({ type: 'timestamptz' }) updated_at: Date;
  @ManyToOne(() => Video, (video) => video.upload_sessions)
  @JoinColumn([
    { name: 'video_id', referencedColumnName: 'id' },
    { name: 'channel_id', referencedColumnName: 'channel_id' },
  ])
  video: Video;
}
