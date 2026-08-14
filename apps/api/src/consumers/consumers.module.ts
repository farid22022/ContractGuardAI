import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ProjectsModule } from '../projects/projects.module';
import { ConsumersController } from './consumers.controller';
import { ConsumersService } from './consumers.service';

@Module({
  imports: [AuthModule, ProjectsModule],
  controllers: [ConsumersController],
  providers: [ConsumersService]
})
export class ConsumersModule {}
