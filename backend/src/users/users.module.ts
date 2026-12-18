import { ProjectEntity } from '../database/entities';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserEntity, RoleEntity, ProjectTaskEntity, TaskEntity, AppSettingEntity, PersonEntity } from '../database/entities';
import { AuthModule } from '../auth/auth.module';
import { UsersController } from './users.controller';
import { RolesController } from './roles.controller';
import { UsersService } from './users.service';
import { RolesService } from './roles.service';
import { AccessImportService } from './access-import.service';

@Module({
  imports: [TypeOrmModule.forFeature([UserEntity, RoleEntity, ProjectTaskEntity, TaskEntity, AppSettingEntity, PersonEntity, ProjectEntity]), AuthModule],
  controllers: [UsersController, RolesController],
  providers: [UsersService, RolesService, AccessImportService],
})
export class UsersModule {}
