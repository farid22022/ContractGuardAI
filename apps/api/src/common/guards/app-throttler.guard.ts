import { ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  InjectThrottlerOptions,
  InjectThrottlerStorage,
  ThrottlerGuard
} from '@nestjs/throttler';
import { ThrottlerModuleOptions } from '@nestjs/throttler/dist/throttler-module-options.interface';
import { ThrottlerStorage } from '@nestjs/throttler/dist/throttler-storage.interface';

@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  constructor(
    @InjectThrottlerOptions() options: ThrottlerModuleOptions,
    @InjectThrottlerStorage() storageService: ThrottlerStorage,
    reflector: Reflector
  ) {
    super(options, storageService, reflector);
  }

  canActivate(context: ExecutionContext): Promise<boolean> {
    if (process.env.NODE_ENV === 'test' || process.env.RATE_LIMIT_DISABLED === '1') {
      return Promise.resolve(true);
    }
    return super.canActivate(context);
  }
}
