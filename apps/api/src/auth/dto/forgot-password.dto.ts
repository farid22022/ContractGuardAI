import { Transform } from 'class-transformer';
import { IsEmail } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class ForgotPasswordDto {
  @Transform(trim)
  @IsEmail()
  email!: string;
}
