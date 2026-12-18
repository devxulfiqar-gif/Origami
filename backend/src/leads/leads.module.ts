import { FileRoomModule } from '../file-room/file-room.module';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LeadsController } from './leads.controller';
import { LeadsService } from './leads.service';
import { DealEntity, FileRoomFileEntity, LeadEntity, LeadFilesEntity, LeadVersionEntity, ProjectEntity, ProjectPhaseEntity, ProjectTaskEntity, RfiEntity, TaskEntity, UserEntity } from '../database/entities';
import { AllFilesService } from './all-files.service';
import { ClientWelcomeService } from './client-welcome.service';
import { ClientUploadController } from './client-upload.controller';
import { TasksModule } from '../tasks/tasks.module';
import { GoogleModule } from '../google/google.module';
import { AuthModule } from '../auth/auth.module';
import { LeadFilesService } from './lead-files.service';
import { LeadFilesController } from './lead-files.controller';
import { RescheduleService } from './reschedule.service';
import { RescheduleController, ReschedulePublicController } from './reschedule.controller';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
    imports: [TypeOrmModule.forFeature([DealEntity, LeadEntity, LeadVersionEntity, ProjectEntity, LeadFilesEntity, UserEntity, TaskEntity, ProjectTaskEntity, ProjectPhaseEntity, RfiEntity, FileRoomFileEntity]), TasksModule, GoogleModule, AuthModule, FileRoomModule, NotificationsModule],
    controllers: [LeadsController, LeadFilesController, ClientUploadController, ReschedulePublicController, RescheduleController],
    providers: [LeadsService, LeadFilesService, ClientWelcomeService, AllFilesService, RescheduleService],
    exports: [LeadsService],
})
export class LeadsModule { }
