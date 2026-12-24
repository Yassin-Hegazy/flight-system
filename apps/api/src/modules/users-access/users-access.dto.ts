import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
  type ValidationOptions,
  registerDecorator,
} from 'class-validator';
import { EARLIEST_BIRTH_DATE, splitFullName } from '../../shared/person-name';
import { isLocalDate } from '../../shared/time';
import { passwordProblem } from './users-access.domain';

/**
 * Field validation lives here, once, at the HTTP boundary (S1 section 6.1). The password rule is the
 * domain's own function, so the DTO and the use case can never disagree about it.
 */
function IsAcceptablePassword(options?: ValidationOptions): PropertyDecorator {
  return (target, propertyName) => {
    registerDecorator({
      name: 'isAcceptablePassword',
      target: target.constructor,
      propertyName: propertyName as string,
      options,
      validator: {
        validate: (value: unknown) => typeof value === 'string' && passwordProblem(value) === null,
        defaultMessage: (args) =>
          (typeof args?.value === 'string' && passwordProblem(args.value)) ||
          'Password must be a string',
      },
    });
  };
}

/** A real calendar date (YYYY-MM-DD) that is not in the future and not before 1900. */
function IsBirthDate(options?: ValidationOptions): PropertyDecorator {
  return (target, propertyName) => {
    registerDecorator({
      name: 'isBirthDate',
      target: target.constructor,
      propertyName: propertyName as string,
      options: { message: '$property must be a past date written as YYYY-MM-DD', ...options },
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' &&
          isLocalDate(value) &&
          value >= EARLIEST_BIRTH_DATE &&
          value <= new Date().toISOString().slice(0, 10),
      },
    });
  };
}

/** A full name a booking passenger form can fill from (US-USR-06 AC-2). */
function IsPassengerName(options?: ValidationOptions): PropertyDecorator {
  return (target, propertyName) => {
    registerDecorator({
      name: 'isPassengerName',
      target: target.constructor,
      propertyName: propertyName as string,
      options: {
        message: "$property must be a first and a last name, in letters, spaces, - or '",
        ...options,
      },
      validator: {
        validate: (value: unknown) => typeof value === 'string' && splitFullName(value) !== null,
      },
    });
  };
}

const PHONE = /^[+0-9 ()-]{7,30}$/;

/** Drops the spaces around a text, so a name of only spaces counts as empty. */
const trimmed = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** An empty phone means "no phone", which is stored as null. */
const phoneOrNull = ({ value }: { value: unknown }) => trimmed({ value }) || null;

/** The field may be left out, but null is a mistake (IsOptional would let null through). */
const IsGiven = () => ValidateIf((_, value: unknown) => value !== undefined);

export class RegisterInput {
  @ApiProperty({ example: 'nour.hassan@example.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({
    example: 'Correct-Horse-2026',
    description: 'At least 10 characters, at most 72 bytes.',
  })
  @IsAcceptablePassword()
  password!: string;

  @ApiProperty({ example: 'Nour Hassan', minLength: 2, maxLength: 120 })
  @Transform(trimmed)
  @IsString()
  @Length(2, 120)
  name!: string;

  @ApiPropertyOptional({
    example: '+20 100 000 0000',
    type: String,
    nullable: true,
    description: '7 to 30 digits, spaces, +, - or brackets.',
  })
  @Transform(phoneOrNull)
  @IsOptional()
  @Matches(PHONE, { message: 'phone must be 7 to 30 digits, spaces, +, - or brackets' })
  phone?: string | null;
}

export class SignInInput {
  @ApiProperty({ example: 'traveler@example.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'Traveler-Local-2026!' })
  @IsString()
  @MinLength(1)
  password!: string;
}

export class PasswordResetRequestInput {
  @ApiProperty({ example: 'nour.hassan@example.com' })
  @IsEmail()
  email!: string;
}

export class PasswordResetInput {
  /** Any text is accepted here: a wrong one is a link that is not valid, not a bad field. */
  @ApiProperty({
    example: 'q0Jx3v8m2ZlT5yC1rW7nK4bH9dF6sA0eGuPiOaLwXzE',
    description: 'What follows "#token=" in the link that was emailed.',
  })
  @IsString()
  @MaxLength(200)
  token!: string;

  @ApiProperty({
    example: 'Correct-Horse-2027',
    description: 'At least 10 characters, at most 72 bytes.',
  })
  @IsAcceptablePassword()
  password!: string;
}

export class ProfileInput {
  @ApiPropertyOptional({ example: 'Nour M. Hassan', minLength: 2, maxLength: 120 })
  @Transform(trimmed)
  @IsGiven()
  @IsString()
  @Length(2, 120)
  name?: string;

  @ApiPropertyOptional({
    example: '+20 100 000 0001',
    type: String,
    nullable: true,
    description: 'Null or an empty text removes the phone on file.',
  })
  @Transform(phoneOrNull)
  @IsOptional()
  @Matches(PHONE, { message: 'phone must be 7 to 30 digits, spaces, +, - or brackets' })
  phone?: string | null;

  @ApiPropertyOptional({ example: 'nour.new@example.com' })
  @IsGiven()
  @IsEmail()
  email?: string;

  /** Required when changing the email (US-USR-02 AC-1). */
  @ApiPropertyOptional({ description: 'Required when changing the email.' })
  @IsOptional()
  @IsString()
  currentPassword?: string;
}

export class ChangePasswordInput {
  @ApiProperty({ example: 'Correct-Horse-2026' })
  @IsString()
  @MinLength(1)
  current!: string;

  @ApiProperty({
    example: 'Correct-Horse-2027',
    description: 'At least 10 characters, at most 72 bytes.',
  })
  @IsAcceptablePassword()
  next!: string;
}

/** The same name and date-of-birth rules a booking passenger has (US-USR-06 AC-2). */
export class SavedTravelerInput {
  @ApiProperty({
    example: 'Omar Hassan',
    description: "First name, a space, then last name; each 1 to 50 letters, spaces, - or '.",
  })
  @IsPassengerName()
  name!: string;

  @ApiProperty({ example: '2015-06-01', description: 'A past date written as YYYY-MM-DD.' })
  @IsBirthDate()
  dateOfBirth!: string;
}
