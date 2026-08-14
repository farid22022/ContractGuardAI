import { Body, Controller, Headers, Post, Req } from '@nestjs/common';
import { Request } from 'express';
import { GitHubService } from './github.service';

type RawRequest = Request & { rawBody?: Buffer };

@Controller('github')
export class GitHubWebhookController {
  constructor(private readonly github: GitHubService) {}

  @Post('webhook')
  webhook(
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Req() request: RawRequest,
    @Body() body: unknown
  ) {
    const rawBody = request.rawBody ?? Buffer.from(JSON.stringify(body ?? {}));
    return this.github.webhook(headers, rawBody, body);
  }
}
