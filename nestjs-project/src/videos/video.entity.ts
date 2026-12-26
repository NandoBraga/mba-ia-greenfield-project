import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Channel } from '../channels/entities/channel.entity';
import { VideoUploadSession } from './video-upload-session.entity';

@Entity('videos')
@Index('UQ_video_channel', ['id', 'channel_id'], { unique: true })
export class Video {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'uuid' }) channel_id: string;
  @Column({ type: 'enum', enum: ['draft'], default: 'draft' })
  publication_status: 'draft';
  @Column({
    type: 'enum',
    enum: ['awaiting_upload', 'queued', 'processing', 'ready', 'failed'],
    default: 'awaiting_upload',
  })
  processing_status:
    | 'awaiting_upload'
    | 'queued'
    | 'processing'
    | 'ready'
    | 'failed';
  @Column({ type: 'text', nullable: true, unique: true }) original_object_key:
    | string
    | null;
  @Column({ type: 'text', nullable: true }) playback_object_key: string | null;
  @Column({ type: 'text', nullable: true }) thumbnail_object_key: string | null;
  @Column({ type: 'bigint', nullable: true }) duration_ms: string | null;
  @Column({ type: 'jsonb', nullable: true }) metadata: Record<
    string,
    unknown
  > | null;
  @CreateDateColumn({ type: 'timestamptz' }) created_at: Date;
  @UpdateDateColumn({ type: 'timestamptz' }) updated_at: Date;
  @ManyToOne(() => Channel, (channel) => channel.videos)
  @JoinColumn({ name: 'channel_id' })
  channel: Channel;
  @OneToMany(() => VideoUploadSession, (session) => session.video)
  upload_sessions: VideoUploadSession[];
}
