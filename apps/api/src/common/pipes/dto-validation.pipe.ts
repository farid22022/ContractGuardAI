import { BadRequestException, Type, ValidationPipe } from '@nestjs/common';

export function createDtoValidationPipe(expectedType?: Type<unknown>) {
  return new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
    expectedType,
    exceptionFactory: (errors) =>
      new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Invalid request',
        details: errors.map((error) => ({
          field: error.property,
          errors: Object.values(error.constraints ?? {})
        }))
      })
  });
}
