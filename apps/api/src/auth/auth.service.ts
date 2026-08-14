import { BadRequestException, ConflictException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { AuthenticatedUser } from './types/authenticated-user';

export function getJwtSecret(config: ConfigService) {
  const secret = config.get<string>('JWT_SECRET');
  if (!secret && process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET is required in production.');
  }
  return secret ?? 'dev-only-contractguard-secret';
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(UsersService)
    private readonly usersService: UsersService,
    @Inject(JwtService)
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly config: ConfigService
  ) {}

  async register(input: { name: string; email: string; password: string }) {
    const existing = await this.usersService.findByEmail(input.email);
    if (existing) {
      throw new ConflictException({
        code: 'ACCOUNT_EXISTS',
        message: 'Unable to create account with those credentials'
      });
    }

    const passwordHash = await bcrypt.hash(input.password, 12);
    return this.usersService.create({
      name: input.name,
      email: input.email.toLowerCase(),
      passwordHash
    });
  }

  async validateCredentials(email: string, password: string): Promise<AuthenticatedUser> {
    const user = await this.usersService.findByEmail(email);
    if (!user) {
      throw this.invalidCredentials();
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw this.invalidCredentials();
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email
    };
  }

  async signSession(user: AuthenticatedUser) {
    return this.jwtService.signAsync({
      sub: user.id,
      email: user.email
    });
  }

  async requestPasswordReset(email: string) {
    const user = await this.usersService.findByEmail(email);
    if (!user) {
      return resetRequested();
    }

    const token = randomBytes(32).toString('base64url');
    const ttlMinutes = readInteger(this.config.get<string>('PASSWORD_RESET_TTL_MINUTES'), 15);
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + ttlMinutes * 60_000)
      }
    });

    await this.prisma.passwordResetToken.deleteMany({
      where: {
        userId: user.id,
        OR: [
          { expiresAt: { lt: new Date() } },
          { usedAt: { not: null } }
        ]
      }
    });

    return {
      ...resetRequested(),
      ...(process.env.NODE_ENV === 'production' ? {} : { devResetToken: token })
    };
  }

  async resetPassword(token: string, password: string) {
    const reset = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true }
    });
    if (!reset || reset.usedAt || reset.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException({
        code: 'PASSWORD_RESET_TOKEN_INVALID',
        message: 'Password reset token is invalid or expired.'
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: reset.userId },
        data: { passwordHash }
      }),
      this.prisma.passwordResetToken.update({
        where: { id: reset.id },
        data: { usedAt: new Date() }
      }),
      this.prisma.passwordResetToken.updateMany({
        where: { userId: reset.userId, usedAt: null, id: { not: reset.id } },
        data: { usedAt: new Date() }
      })
    ]);

    return { success: true };
  }

  private invalidCredentials() {
    return new UnauthorizedException({
      code: 'UNAUTHORIZED',
      message: 'Invalid email or password'
    });
  }
}

function resetRequested() {
  return {
    success: true,
    message: 'If an account exists for that email, a password reset has been prepared.'
  };
}

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function readInteger(value: string | undefined, fallback: number) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
