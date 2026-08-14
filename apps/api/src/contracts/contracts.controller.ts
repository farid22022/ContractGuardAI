import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/types/authenticated-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { createDtoValidationPipe } from '../common/pipes/dto-validation.pipe';
import { ContractsService } from './contracts.service';
import { CompareContractDto } from './dto/compare-contract.dto';
import { CreateContractVersionDto } from './dto/create-contract-version.dto';
import { CreateContractDto } from './dto/create-contract.dto';
import { UpdateContractDto } from './dto/update-contract.dto';
import { ValidateSpecificationDto } from './dto/validate-specification.dto';

type UploadedSpecFile = {
  originalname: string;
  buffer: Buffer;
};

@Controller()
@UseGuards(JwtAuthGuard)
export class ContractsController {
  constructor(@Inject(ContractsService) private readonly contractsService: ContractsService) {}

  @Post('contracts/validate')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  validate(
    @UploadedFile() file: UploadedSpecFile | undefined,
    @Body() body: Partial<ValidateSpecificationDto>
  ) {
    const specification = file?.buffer.toString('utf8') ?? body.specification ?? '';
    const fileName = file?.originalname ?? body.fileName;
    return this.contractsService.validate({ specification, fileName });
  }

  @Post('projects/:projectId/contracts')
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId') projectId: string,
    @Body(createDtoValidationPipe(CreateContractDto)) dto: CreateContractDto
  ) {
    return this.contractsService.create(user.id, projectId, dto);
  }

  @Get('projects/:projectId/contracts')
  findAll(@CurrentUser() user: AuthenticatedUser, @Param('projectId') projectId: string) {
    return this.contractsService.findAll(user.id, projectId);
  }

  @Get('contracts/:id')
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.contractsService.findOne(user.id, id);
  }

  @Patch('contracts/:id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(createDtoValidationPipe(UpdateContractDto)) dto: UpdateContractDto
  ) {
    return this.contractsService.update(user.id, id, dto);
  }

  @Delete('contracts/:id')
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.contractsService.remove(user.id, id);
  }

  @Post('contracts/:contractId/versions')
  createVersion(
    @CurrentUser() user: AuthenticatedUser,
    @Param('contractId') contractId: string,
    @Body(createDtoValidationPipe(CreateContractVersionDto)) dto: CreateContractVersionDto
  ) {
    return this.contractsService.createVersion(user.id, contractId, dto);
  }

  @Get('contracts/:contractId/versions')
  findVersions(@CurrentUser() user: AuthenticatedUser, @Param('contractId') contractId: string) {
    return this.contractsService.findVersions(user.id, contractId);
  }

  @Get('contracts/:contractId/versions/:versionId')
  findVersion(
    @CurrentUser() user: AuthenticatedUser,
    @Param('contractId') contractId: string,
    @Param('versionId') versionId: string
  ) {
    return this.contractsService.findVersion(user.id, contractId, versionId);
  }

  @Delete('contracts/:contractId/versions/:versionId')
  removeVersion(
    @CurrentUser() user: AuthenticatedUser,
    @Param('contractId') contractId: string,
    @Param('versionId') versionId: string
  ) {
    return this.contractsService.removeVersion(user.id, contractId, versionId);
  }

  @Post('contracts/:contractId/compare')
  compare(
    @CurrentUser() user: AuthenticatedUser,
    @Param('contractId') contractId: string,
    @Body(createDtoValidationPipe(CompareContractDto)) dto: CompareContractDto
  ) {
    return this.contractsService.compare(user.id, contractId, dto);
  }

  @Get('contracts/:contractId/changes')
  findChanges(
    @CurrentUser() user: AuthenticatedUser,
    @Param('contractId') contractId: string,
    @Query() query: { breaking?: string; severity?: string; sort?: string }
  ) {
    return this.contractsService.findChanges(user.id, contractId, query);
  }
}
