import { Body, Controller, Get, Inject, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/types/authenticated-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { createDtoValidationPipe } from '../common/pipes/dto-validation.pipe';
import { UpdateFindingStatusDto } from './dto/update-finding-status.dto';
import { FindingsService } from './findings.service';

@Controller('findings')
@UseGuards(JwtAuthGuard)
export class FindingsController {
  constructor(@Inject(FindingsService) private readonly findingsService: FindingsService) {}

  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: { status?: string; severity?: string; projectId?: string }
  ) {
    return this.findingsService.findAll(user.id, query);
  }

  @Get(':id')
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.findingsService.findOne(user.id, id);
  }

  @Patch(':id/status')
  updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(createDtoValidationPipe(UpdateFindingStatusDto)) dto: UpdateFindingStatusDto
  ) {
    return this.findingsService.updateStatus(user.id, id, dto);
  }
}
