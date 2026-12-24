import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ApiErrors, ApiSession } from '../../shared/api-docs';
import type { Request, Response } from 'express';
import { AppError, validationError } from '../../shared/errors';
import { AtMostPerMinute } from '../../shared/request-limit';
import type { Result } from '../../shared/result';
import {
  Action,
  AdminGuard,
  Ctx,
  type Principal,
  type RequestContext,
  SignedInGuard,
  signedIn,
  WithAuth,
  WithOwnership,
  WithRole,
} from './access';
import {
  COOKIE_OPTIONS,
  SESSION_COOKIE,
  SESSION_MAX_AGE_MS,
  sessionTokenFrom,
} from './principal.middleware';
import { PasswordReset } from './password-reset';
import {
  ChangePasswordInput,
  PasswordResetInput,
  PasswordResetRequestInput,
  ProfileInput,
  RegisterInput,
  SavedTravelerInput,
  SignInInput,
} from './users-access.dto';
import { UserRole } from './users-access.domain';
import { type SavedTraveler, USERS_API, type UsersApi } from './users-api';

// The same body WithOwnership answers with, so a malformed ID, a missing traveler and someone
// else's traveler are indistinguishable.
function travelerNotFound(): AppError {
  return AppError.notFound('NOT_FOUND', 'Not found.');
}

function created(result: Result<string, 'EMAIL_TAKEN' | 'WEAK_PASSWORD'>): { id: string } {
  if (result.ok) return { id: result.value };
  if (result.error === 'EMAIL_TAKEN') {
    throw AppError.conflict('EMAIL_TAKEN', 'An account with this email already exists.', {
      email: 'Email address is already in use',
    });
  }
  throw validationError({ password: 'Password does not meet the requirements' });
}

// A malformed ID gets the same answer as an unknown one, so the response reveals nothing extra.
const TRAVELER_ID = new ParseUUIDPipe({ exceptionFactory: travelerNotFound });

/**
 * Account routes. Each protected route wraps its use case (an Action) in the access decorators it
 * needs and executes the result; a public route calls its use case directly. The controller only
 * maps results to HTTP.
 */
@ApiTags('Users and Access')
@Controller('users')
export class UsersAccessController {
  constructor(
    @Inject(USERS_API) private readonly users: UsersApi,
    private readonly passwordReset: PasswordReset,
  ) {}

  @Post('register')
  @AtMostPerMinute(10)
  @ApiOperation({ summary: 'Register a traveler account' })
  @ApiCreatedResponse({ description: "The new account's ID." })
  @ApiErrors(400, 409, 429)
  async register(@Body() input: RegisterInput): Promise<{ id: string }> {
    return created(await this.users.register(input));
  }

  /** Only an administrator creates another administrator (US-USR-04 AC-3). */
  @UseGuards(AdminGuard)
  @Post('admins')
  @ApiOperation({ summary: 'Create another administrator (administrators only)' })
  @ApiCreatedResponse({ description: "The new administrator's ID." })
  @ApiSession(400, 403, 409)
  createAdmin(@Ctx() ctx: RequestContext, @Body() input: RegisterInput): Promise<{ id: string }> {
    return new WithAuth(
      new WithRole(
        new Action(async () => created(await this.users.createAdmin(input))),
        UserRole.Admin,
      ),
    ).execute(ctx, undefined);
  }

  /**
   * On success the session token is set only as an HttpOnly cookie; the body carries who signed in,
   * never the token (S1 section 3.3). Both failure reasons are a 401, and an unknown email gets the
   * same response as a wrong password (US-USR-05 AC-1).
   */
  @Post('sign-in')
  @AtMostPerMinute(20)
  @ApiOperation({ summary: 'Sign in; sets the HttpOnly session cookie' })
  @ApiOkResponse({ description: 'Who signed in. The session token is only in the cookie.' })
  @ApiErrors(400, 401, 429)
  @HttpCode(200)
  async signIn(
    @Body() input: SignInInput,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Principal | null> {
    const result = await this.users.signIn(input.email, input.password);
    if (!result.ok) {
      throw result.error === 'LOCKED'
        ? AppError.unauthenticated('SIGN_IN_LOCKED', 'Too many failed attempts. Try again later.')
        : AppError.unauthenticated('INVALID_CREDENTIALS', 'Invalid email or password.');
    }
    response.cookie(SESSION_COOKIE, result.value, {
      ...COOKIE_OPTIONS,
      maxAge: SESSION_MAX_AGE_MS,
    });
    return this.users.currentUser(result.value);
  }

  /** Deletes the server-side session, so a copied cookie stops working (US-USR-05 AC-2). */
  @Post('sign-out')
  @ApiOperation({ summary: 'Sign out and end the server-side session' })
  @ApiNoContentResponse({ description: 'Signed out; the cookie is cleared.' })
  @HttpCode(204)
  async signOut(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const token = sessionTokenFrom(request.headers.cookie);
    if (token) await this.users.signOut(token);
    response.clearCookie(SESSION_COOKIE, COOKIE_OPTIONS);
  }

  /**
   * Answers before the account is looked up: every address gets the same answer, and a slow mail
   * service keeps nobody waiting (US-USR-08).
   */
  @Post('password-reset')
  @AtMostPerMinute(5)
  @ApiOperation({ summary: 'Ask for an email with a link to choose a new password' })
  @ApiNoContentResponse({
    description: 'Received. The same answer whether or not the address has an account.',
  })
  @ApiErrors(400, 429)
  @HttpCode(204)
  requestPasswordReset(@Body() input: PasswordResetRequestInput): void {
    void this.passwordReset.request(input.email);
  }

  @Post('password-reset/confirm')
  @AtMostPerMinute(10)
  @ApiOperation({ summary: 'Choose a new password with the link from the email' })
  @ApiNoContentResponse({ description: 'Changed. Every device is signed out.' })
  @ApiErrors(400, 429)
  @HttpCode(204)
  async confirmPasswordReset(@Body() input: PasswordResetInput): Promise<void> {
    const result = await this.passwordReset.confirm(input.token, input.password);
    if (result.ok) return;
    if (result.error === 'WEAK_PASSWORD') {
      throw validationError({ password: 'Password does not meet the requirements' });
    }
    throw AppError.badRequest(
      'RESET_LINK_INVALID',
      'This link has expired or was already used. Ask for a new one.',
    );
  }

  @UseGuards(SignedInGuard)
  @Get('me')
  @ApiOperation({ summary: 'Read who is signed in' })
  @ApiOkResponse({ description: 'Your ID, email, name, role and phone (null when none is saved).' })
  @ApiSession()
  me(@Ctx() ctx: RequestContext): Promise<Principal & { phone: string | null }> {
    return new WithAuth(
      new Action(async (caller: RequestContext) => {
        const principal = signedIn(caller);
        // The session knows who you are; the phone is read from the account each time.
        return { ...principal, phone: await this.users.phoneOf(principal.id) };
      }),
    ).execute(ctx, undefined);
  }

  @UseGuards(SignedInGuard)
  @Patch('me')
  @ApiOperation({ summary: 'Update your name, phone or email' })
  @ApiNoContentResponse({ description: 'Saved.' })
  @ApiSession(400, 409)
  @HttpCode(204)
  updateProfile(@Ctx() ctx: RequestContext, @Body() input: ProfileInput): Promise<void> {
    return new WithAuth(
      new Action(async (caller: RequestContext) => {
        const principal = signedIn(caller);
        const result = await this.users.updateProfile(principal.id, input);
        if (result.ok) return;
        if (result.error.code === 'EMAIL_TAKEN') {
          throw AppError.conflict(
            'EMAIL_TAKEN',
            'An account with this email already exists.',
            result.error.fieldErrors,
          );
        }
        throw validationError(result.error.fieldErrors);
      }),
    ).execute(ctx, undefined);
  }

  @UseGuards(SignedInGuard)
  @Patch('me/password')
  @ApiOperation({ summary: 'Change your password' })
  @ApiNoContentResponse({ description: 'Changed.' })
  @ApiSession(400)
  @HttpCode(204)
  changePassword(
    @Ctx() ctx: RequestContext,
    @Req() request: Request,
    @Body() input: ChangePasswordInput,
  ): Promise<void> {
    return new WithAuth(
      new Action(async (caller: RequestContext) => {
        const principal = signedIn(caller);
        const result = await this.users.changePassword(
          principal.id,
          input.current,
          input.next,
          sessionTokenFrom(request.headers.cookie),
        );
        if (result.ok) return;
        throw result.error === 'INVALID_CURRENT'
          ? validationError({ current: 'Current password is incorrect' })
          : validationError({ next: 'Password does not meet the requirements' });
      }),
    ).execute(ctx, undefined);
  }

  // A saved traveler is changed or deleted only through WithOwnership, so another user's traveler
  // answers exactly like one that does not exist (US-USR-01 AC-1, US-USR-06 AC-3).
  private readonly travelerOwner = (ref: string) => this.users.savedTravelerOwner(ref);

  @UseGuards(SignedInGuard)
  @Get('me/saved-travelers')
  @ApiOperation({ summary: 'List your saved travelers' })
  @ApiOkResponse({ description: 'Your saved travelers.' })
  @ApiSession()
  listSavedTravelers(@Ctx() ctx: RequestContext): Promise<SavedTraveler[]> {
    return new WithAuth(
      new Action((caller: RequestContext) => this.users.listSavedTravelers(signedIn(caller).id)),
    ).execute(ctx, undefined);
  }

  @UseGuards(SignedInGuard)
  @Post('me/saved-travelers')
  @ApiOperation({ summary: 'Save a traveler to reuse when booking' })
  @ApiCreatedResponse({ description: 'The saved traveler.' })
  @ApiSession(400, 409)
  addSavedTraveler(
    @Ctx() ctx: RequestContext,
    @Body() input: SavedTravelerInput,
  ): Promise<SavedTraveler> {
    return new WithAuth(
      new Action(async (caller: RequestContext) => {
        const principal = signedIn(caller);
        const result = await this.users.addSavedTraveler(principal.id, input);
        if (!result.ok) {
          throw AppError.conflict('SAVED_TRAVELER_LIMIT', 'You can save up to 10 travelers.');
        }
        return result.value;
      }),
    ).execute(ctx, undefined);
  }

  @UseGuards(SignedInGuard)
  @Patch('me/saved-travelers/:id')
  @ApiOperation({ summary: 'Edit one of your saved travelers' })
  @ApiOkResponse({ description: 'The saved traveler as edited.' })
  @ApiSession(400, 404)
  updateSavedTraveler(
    @Ctx() ctx: RequestContext,
    @Param('id', TRAVELER_ID) id: string,
    @Body() input: SavedTravelerInput,
  ): Promise<SavedTraveler> {
    return new WithAuth(
      new WithOwnership(
        new Action(async (caller: RequestContext, { ref }: { ref: string }) => {
          const result = await this.users.updateSavedTraveler(signedIn(caller).id, ref, input);
          if (!result.ok) throw travelerNotFound();
          return result.value;
        }),
        this.travelerOwner,
      ),
    ).execute(ctx, { ref: id });
  }

  @UseGuards(SignedInGuard)
  @Delete('me/saved-travelers/:id')
  @ApiOperation({ summary: 'Delete one of your saved travelers' })
  @ApiNoContentResponse({ description: 'Deleted.' })
  @ApiSession(404)
  @HttpCode(204)
  deleteSavedTraveler(
    @Ctx() ctx: RequestContext,
    @Param('id', TRAVELER_ID) id: string,
  ): Promise<void> {
    return new WithAuth(
      new WithOwnership(
        new Action(async (caller: RequestContext, { ref }: { ref: string }) => {
          const result = await this.users.deleteSavedTraveler(signedIn(caller).id, ref);
          if (!result.ok) throw travelerNotFound();
        }),
        this.travelerOwner,
      ),
    ).execute(ctx, { ref: id });
  }
}
