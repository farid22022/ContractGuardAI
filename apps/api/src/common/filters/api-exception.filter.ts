import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus
} from '@nestjs/common';
import { Response } from 'express';
import { RequestWithContext } from '../request-context';
import { sanitizeForLog } from '../security/redaction';

type ErrorBody = {
  statusCode?: number;
  code?: string;
  message?: string | string[];
  details?: unknown;
};

const statusCodeMap: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: 'VALIDATION_ERROR',
  [HttpStatus.UNAUTHORIZED]: 'UNAUTHORIZED',
  [HttpStatus.FORBIDDEN]: 'FORBIDDEN',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
  [HttpStatus.CONFLICT]: 'CONFLICT'
};

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const request = host.switchToHttp().getRequest<RequestWithContext>();
    const response = host.switchToHttp().getResponse<Response>();
    const requestId = request.requestId ?? null;

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse() as ErrorBody | string;
      const normalized = this.normalizeHttpError(status, body);
      if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
        this.logError(request, requestId, exception);
      }
      response.status(status).json({ ...normalized, requestId });
      return;
    }

    this.logError(request, requestId, exception);
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Unexpected server error',
      requestId
    });
  }

  private normalizeHttpError(status: number, body: ErrorBody | string) {
    if (typeof body === 'object' && body !== null) {
      return {
        statusCode: status,
        code: body.code ?? statusCodeMap[status] ?? 'REQUEST_ERROR',
        message: Array.isArray(body.message)
          ? body.message.join(', ')
          : body.message ?? 'Request failed',
        ...(body.details ? { details: body.details } : {})
      };
    }

    return {
      statusCode: status,
      code: statusCodeMap[status] ?? 'REQUEST_ERROR',
      message: body || 'Request failed'
    };
  }

  private logError(request: RequestWithContext, requestId: string | null, exception: unknown) {
    const error = exception instanceof Error
      ? { name: exception.name, message: exception.message, stack: exception.stack }
      : { message: 'Unknown error' };
    process.stderr.write(`${JSON.stringify(sanitizeForLog({
      level: 'error',
      event: 'api_exception',
      requestId,
      method: request.method,
      path: request.originalUrl ?? request.url,
      error
    }))}\n`);
  }
}
