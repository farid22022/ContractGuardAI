import { randomUUID } from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { redactSecrets, sanitizeForLog } from './security/redaction';

export type RequestWithContext = Request & {
  requestId?: string;
};

export function requestContextMiddleware(request: RequestWithContext, response: Response, next: NextFunction) {
  const requestId = request.header('x-request-id') || `req_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
  request.requestId = requestId;
  response.setHeader('x-request-id', requestId);

  const startedAt = Date.now();
  response.on('finish', () => {
    const log = {
      level: response.statusCode >= 500 ? 'error' : response.statusCode >= 400 ? 'warn' : 'info',
      event: 'http_request',
      requestId,
      method: request.method,
      path: redactSecrets(request.originalUrl ?? request.url),
      statusCode: response.statusCode,
      durationMs: Date.now() - startedAt,
      userAgent: request.header('user-agent') ?? null,
      ip: request.ip
    };
    process.stdout.write(`${JSON.stringify(sanitizeForLog(log))}\n`);
  });

  next();
}
