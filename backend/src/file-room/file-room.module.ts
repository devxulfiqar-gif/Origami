import { FolderAccessService } from './folder-access.service';
import { TrackingModule } from '../tracking/tracking.module';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FileRoomFileEntity, FileRoomFolderEntity, FileRoomShareEntity, MarkupLayerEntity, MarkupSymbolEntity, PdfMarkupEntity, PersonEntity, ProgressPhotoEntity, ProgressNoteEntity, ProjectEntity, FileRoomFolderAccessEntity, UserEntity } from '../database/entities';
import { MarkupsService } from './markups.service';
import { DrawingSetsService } from './drawing-sets.service';
import { ProgressPhotosController } from './progress-photos.controller';
import { ProgressPhotosService } from './progress-photos.service';
import { GoogleModule } from '../google/google.module';
import { AuthModule } from '../auth/auth.module';
import { FileRoomController } from './file-room.controller';
import { FilePreviewsService } from './file-previews.service';
import { FileRoomService } from './file-room.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([FileRoomFileEntity, FileRoomFolderEntity, FileRoomShareEntity, MarkupSymbolEntity, MarkupLayerEntity, PersonEntity, PdfMarkupEntity, ProjectEntity, ProgressPhotoEntity, ProgressNoteEntity, FileRoomFolderAccessEntity, UserEntity]),
    GoogleModule,
    AuthModule,
    TrackingModule,
  ],
  controllers: [FileRoomController, ProgressPhotosController],
  providers: [FileRoomService, ProgressPhotosService, MarkupsService, FilePreviewsService, FolderAccessService, DrawingSetsService],
  exports: [FileRoomService, FilePreviewsService, FolderAccessService],
})
export class FileRoomModule {}
