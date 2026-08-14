import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/types/authenticated-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { createDtoValidationPipe } from '../common/pipes/dto-validation.pipe';
import { UpdateImpactStatusDto } from './dto/update-impact-status.dto';
import { ScannerService } from './scanner.service';

type UploadedArchiveFile = {
  originalname: string;
  buffer: Buffer;
};

@Controller()
@UseGuards(JwtAuthGuard)
export class ScannerController {
  constructor(@Inject(ScannerService) private readonly scannerService: ScannerService) {}

  @Post('consumers/:consumerId/scans')
  scanLocal(@CurrentUser() user: AuthenticatedUser, @Param('consumerId') consumerId: string) {
    return this.scannerService.scanLocal(user.id, consumerId);
  }

  @Post('consumers/:consumerId/scans/archive')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 20 * 1024 * 1024 } }))
  scanArchive(
    @CurrentUser() user: AuthenticatedUser,
    @Param('consumerId') consumerId: string,
    @UploadedFile() file: UploadedArchiveFile | undefined
  ) {
    return this.scannerService.scanArchive(user.id, consumerId, file);
  }

  @Get('consumers/:consumerId/scans')
  findScans(@CurrentUser() user: AuthenticatedUser, @Param('consumerId') consumerId: string) {
    return this.scannerService.findScans(user.id, consumerId);
  }

  @Get('scans/:scanId')
  findScan(@CurrentUser() user: AuthenticatedUser, @Param('scanId') scanId: string) {
    return this.scannerService.findScan(user.id, scanId);
  }

  @Get('scans/:scanId/report')
  report(@CurrentUser() user: AuthenticatedUser, @Param('scanId') scanId: string) {
    return this.scannerService.report(user.id, scanId);
  }

  @Get('consumers/:consumerId/impacts')
  findConsumerImpacts(
    @CurrentUser() user: AuthenticatedUser,
    @Param('consumerId') consumerId: string
  ) {
    return this.scannerService.findConsumerImpacts(user.id, consumerId);
  }

  @Get('contract-changes/:changeId/impacts')
  findChangeImpacts(@CurrentUser() user: AuthenticatedUser, @Param('changeId') changeId: string) {
    return this.scannerService.findChangeImpacts(user.id, changeId);
  }

  @Get('impacts/:impactId')
  findImpact(@CurrentUser() user: AuthenticatedUser, @Param('impactId') impactId: string) {
    return this.scannerService.findImpact(user.id, impactId);
  }

  @Patch('impacts/:impactId/status')
  updateImpactStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('impactId') impactId: string,
    @Body(createDtoValidationPipe(UpdateImpactStatusDto)) dto: UpdateImpactStatusDto
  ) {
    return this.scannerService.updateImpactStatus(user.id, impactId, dto.status);
  }
}
