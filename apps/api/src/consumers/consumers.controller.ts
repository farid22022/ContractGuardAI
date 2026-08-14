import { Body, Controller, Delete, Get, Inject, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { createDtoValidationPipe } from '../common/pipes/dto-validation.pipe';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/types/authenticated-user';
import { ConsumersService } from './consumers.service';
import { CreateConsumerDto } from './dto/create-consumer.dto';
import { UpdateConsumerDto } from './dto/update-consumer.dto';

@Controller()
@UseGuards(JwtAuthGuard)
export class ConsumersController {
  constructor(@Inject(ConsumersService) private readonly consumersService: ConsumersService) {}

  @Post('projects/:projectId/consumers')
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId') projectId: string,
    @Body(createDtoValidationPipe(CreateConsumerDto)) dto: CreateConsumerDto
  ) {
    return this.consumersService.create(user.id, projectId, dto);
  }

  @Get('projects/:projectId/consumers')
  findAll(@CurrentUser() user: AuthenticatedUser, @Param('projectId') projectId: string) {
    return this.consumersService.findAll(user.id, projectId);
  }

  @Get('consumers/:id')
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.consumersService.findOne(user.id, id);
  }

  @Patch('consumers/:id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(createDtoValidationPipe(UpdateConsumerDto)) dto: UpdateConsumerDto
  ) {
    return this.consumersService.update(user.id, id, dto);
  }

  @Delete('consumers/:id')
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.consumersService.remove(user.id, id);
  }
}
