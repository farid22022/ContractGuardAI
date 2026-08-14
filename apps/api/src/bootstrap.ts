import { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { ApiExceptionFilter } from './common/filters/api-exception.filter';
import { createDtoValidationPipe } from './common/pipes/dto-validation.pipe';
import { requestContextMiddleware } from './common/request-context';

export function configureApp(app: INestApplication) {
  app.setGlobalPrefix('api');
  app.use(requestContextMiddleware);
  app.use(cookieParser());
  app.use(
    helmet({
      contentSecurityPolicy: process.env.NODE_ENV === 'production' ? undefined : false
    })
  );

  const allowedOrigins = (process.env.FRONTEND_URL ?? 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin: allowedOrigins,
    credentials: true
  });

  app.useGlobalPipes(createDtoValidationPipe());
  app.useGlobalFilters(new ApiExceptionFilter());
}
