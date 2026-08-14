import { Body, Controller, Delete, Get, Inject, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { createDtoValidationPipe } from '../common/pipes/dto-validation.pipe';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/types/authenticated-user';
import { CreateProviderDto } from './dto/create-provider.dto';
import { UpdateProviderDto } from './dto/update-provider.dto';
import { ProvidersService } from './providers.service';

@Controller()
@UseGuards(JwtAuthGuard)
export class ProvidersController {
  constructor(@Inject(ProvidersService) private readonly providersService: ProvidersService) {}

  @Post('projects/:projectId/providers')
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId') projectId: string,
    @Body(createDtoValidationPipe(CreateProviderDto)) dto: CreateProviderDto
  ) {
    return this.providersService.create(user.id, projectId, dto);
  }

  @Get('projects/:projectId/providers')
  findAll(@CurrentUser() user: AuthenticatedUser, @Param('projectId') projectId: string) {
    return this.providersService.findAll(user.id, projectId);
  }

  @Get('providers/:id')
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.providersService.findOne(user.id, id);
  }

  @Patch('providers/:id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(createDtoValidationPipe(UpdateProviderDto)) dto: UpdateProviderDto
  ) {
    return this.providersService.update(user.id, id, dto);
  }

  @Delete('providers/:id')
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.providersService.remove(user.id, id);
  }
}
