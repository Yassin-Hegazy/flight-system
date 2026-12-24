import { plainToInstance, Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  Min,
  ValidateIf,
  validateSync,
} from 'class-validator';

export enum NodeEnv {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

export enum LogLevel {
  Fatal = 'fatal',
  Error = 'error',
  Warn = 'warn',
  Info = 'info',
  Debug = 'debug',
  Trace = 'trace',
  Silent = 'silent',
}

const LOCAL_WEB_URL = 'http://localhost:3000';

/** `NAME=` in a .env file means the setting is not used. */
const emptyAsUnset = ({ value }: { value: unknown }) => (value === '' ? undefined : value);

/** Environment variables the API needs. Validated once at startup. */
export class Env {
  @IsEnum(NodeEnv)
  NODE_ENV: NodeEnv = NodeEnv.Development;

  @IsInt()
  @Min(1)
  @Max(65535)
  // The explicit type is required: it is what tells class-transformer to convert the string to a number.
  PORT: number = 3001;

  @IsString()
  @Matches(/^postgres(ql)?:\/\//, {
    message: 'DATABASE_URL must be a postgres:// or postgresql:// URL',
  })
  DATABASE_URL!: string;

  @IsEnum(LogLevel)
  LOG_LEVEL: LogLevel = LogLevel.Info;

  /** Limits per visitor (config/request-limits.module.ts): on in production, off elsewhere. */
  @IsIn(['on', 'off'])
  REQUEST_LIMITS!: 'on' | 'off';

  /** Without it no email is really sent (mail/mail.module.ts). */
  @Transform(emptyAsUnset)
  @IsOptional()
  @IsString()
  BREVO_API_KEY?: string;

  /** The address emails come from; Brevo has to have verified it as a sender. */
  @Transform(emptyAsUnset)
  @ValidateIf((env: Env) => env.BREVO_API_KEY !== undefined || env.MAIL_FROM !== undefined)
  @IsEmail({}, { message: 'MAIL_FROM must be the email address that BREVO_API_KEY sends from' })
  MAIL_FROM?: string;

  /**
   * The website's address, for the links in emails. It is a setting and not read from the request,
   * whose Host header the sender chooses.
   */
  @IsUrl(
    { protocols: ['http', 'https'], require_protocol: true, require_tld: false },
    { message: "WEB_URL must be the website's address, such as https://aeron.example.com" },
  )
  WEB_URL!: string;
}

function requestLimits(config: Record<string, unknown>): unknown {
  return config.REQUEST_LIMITS || (config.NODE_ENV === NodeEnv.Production ? 'on' : 'off');
}

/** This laptop's website, unless emails leave for real from a server: then it has to be given. */
function webUrl(config: Record<string, unknown>): unknown {
  const live = config.NODE_ENV === NodeEnv.Production && config.BREVO_API_KEY;
  return config.WEB_URL || (live ? undefined : LOCAL_WEB_URL);
}

/** Used by ConfigModule. Throws, and so stops the application, if any variable is invalid. */
export function validateEnv(config: Record<string, unknown>): Env {
  const env = plainToInstance(
    Env,
    { ...config, REQUEST_LIMITS: requestLimits(config), WEB_URL: webUrl(config) },
    { enableImplicitConversion: true },
  );
  const errors = validateSync(env, { skipMissingProperties: false });

  if (errors.length > 0) {
    const details = errors
      .map((error) => `  - ${error.property}: ${Object.values(error.constraints ?? {}).join('; ')}`)
      .join('\n');
    throw new Error(`Invalid environment variables:\n${details}`);
  }

  return env;
}
