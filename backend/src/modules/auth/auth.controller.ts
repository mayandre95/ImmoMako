import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import { AUTH_COOKIE_NAME } from '../../lib/auth-token';
import { parseBody } from '../../lib/http';
import { AuthGuard } from './auth.guard';
import { AuthService, type PublicUser } from './auth.service';
import { CurrentUser } from './current-user.decorator';

const registerSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8),
  display_name: z.string().trim().min(1).max(80).optional(),
  locale: z.enum(['en', 'fr']).optional(),
  theme: z.enum(['light', 'dark']).optional(),
});

const guestSchema = registerSchema.pick({ locale: true, theme: true });

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const settingsSchema = z
  .object({
    locale: z.enum(['en', 'fr']).optional(),
    theme: z.enum(['light', 'dark']).optional(),
  })
  .refine((v) => v.locale !== undefined || v.theme !== undefined, {
    message: 'At least one setting is required',
  });

const preferencesSchema = z.object({
  incomeMonthlyEur: z.number().nonnegative().nullable(),
  downPaymentEur: z.number().nonnegative().nullable(),
  maxDti: z.number().min(0.05).max(0.6),
  termYears: z.number().int().min(5).max(35),
  propertyType: z.enum(['', 'Appartement', 'Maison']),
  surfaceM2: z.number().min(9).max(1000),
  weights: z.object({
    price: z.number().min(0).max(1),
    social: z.number().min(0).max(1),
    equipment: z.number().min(0).max(1),
    safety: z.number().min(0).max(1),
  }),
});

// OpenAPI version of the schemas above.
const locale = { type: 'string', enum: ['en', 'fr'] };
const theme = { type: 'string', enum: ['light', 'dark'] };
const weight = { type: 'number', minimum: 0, maximum: 1 };

const registerBody = {
  type: 'object',
  properties: {
    email: { type: 'string', format: 'email' },
    password: { type: 'string', format: 'password', minLength: 8 },
    display_name: { type: 'string', maxLength: 80 },
    locale,
    theme,
  },
  required: ['email', 'password'],
};

const guestBody = { type: 'object', properties: { locale, theme } };

const loginBody = {
  type: 'object',
  properties: {
    email: { type: 'string', format: 'email' },
    password: { type: 'string', format: 'password' },
  },
  required: ['email', 'password'],
};

const settingsBody = {
  type: 'object',
  description: 'At least one setting is required.',
  properties: { locale, theme },
};

const preferencesBody = {
  type: 'object',
  properties: {
    incomeMonthlyEur: { type: 'number', nullable: true, minimum: 0 },
    downPaymentEur: { type: 'number', nullable: true, minimum: 0 },
    maxDti: { type: 'number', minimum: 0.05, maximum: 0.6, description: 'Maximum debt-to-income ratio.' },
    termYears: { type: 'integer', minimum: 5, maximum: 35 },
    propertyType: { type: 'string', enum: ['', 'Appartement', 'Maison'] },
    surfaceM2: { type: 'number', minimum: 9, maximum: 1000 },
    weights: {
      type: 'object',
      properties: { price: weight, social: weight, equipment: weight, safety: weight },
      required: ['price', 'social', 'equipment', 'safety'],
    },
  },
  required: [
    'incomeMonthlyEur',
    'downPaymentEur',
    'maxDti',
    'termYears',
    'propertyType',
    'surfaceM2',
    'weights',
  ],
};

const userSchema = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    email: { type: 'string' },
    displayName: { type: 'string' },
    locale,
    theme,
    preferences: { ...preferencesBody, nullable: true },
    onboarded: { type: 'boolean' },
  },
  required: ['id', 'email', 'displayName', 'locale', 'theme', 'preferences', 'onboarded'],
};

function setAuthCookie(res: Response, token: string): void {
  const secure = process.env.COOKIE_SECURE === 'true';
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

function clearAuthCookie(res: Response): void {
  res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @ApiOperation({ summary: 'Create an account and sign in' })
  @ApiBody({ schema: registerBody })
  @ApiCreatedResponse({ description: 'Also sets the session cookie.', schema: userSchema })
  @ApiBadRequestResponse({ description: 'Invalid request body' })
  @ApiConflictResponse({ description: 'Email already registered' })
  @ApiForbiddenResponse({ description: 'Sign-up is disabled (GUEST_ONLY=true)' })
  async register(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const input = parseBody(registerSchema, body);
    const { user, token } = await this.auth.register({
      email: input.email,
      password: input.password,
      displayName: input.display_name,
      locale: input.locale,
      theme: input.theme,
    });
    setAuthCookie(res, token);
    return user;
  }

  @Post('guest')
  @ApiOperation({ summary: 'Try the app without an account' })
  @ApiBody({ schema: guestBody })
  @ApiCreatedResponse({
    description: 'Temporary user, deleted after 7 days. Also sets the session cookie.',
    schema: userSchema,
  })
  @ApiBadRequestResponse({ description: 'Invalid request body' })
  async guest(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const { user, token } = await this.auth.createGuest(parseBody(guestSchema, body ?? {}));
    setAuthCookie(res, token);
    return user;
  }

  @Post('login')
  @ApiOperation({ summary: 'Sign in' })
  @ApiBody({ schema: loginBody })
  @ApiCreatedResponse({ description: 'Also sets the session cookie.', schema: userSchema })
  @ApiBadRequestResponse({ description: 'Invalid request body' })
  @ApiUnauthorizedResponse({ description: 'Invalid email or password' })
  async login(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const input = parseBody(loginSchema, body);
    const { user, token } = await this.auth.login({
      email: input.email,
      password: input.password,
    });
    setAuthCookie(res, token);
    return user;
  }

  @Post('logout')
  @ApiOperation({ summary: 'Sign out' })
  @ApiCreatedResponse({
    description: 'Also clears the session cookie.',
    schema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] },
  })
  logout(@Res({ passthrough: true }) res: Response) {
    clearAuthCookie(res);
    return { ok: true };
  }

  @Get('me')
  @ApiOperation({ summary: 'Signed-in user' })
  @UseGuards(AuthGuard)
  @ApiCookieAuth()
  @ApiOkResponse({ schema: userSchema })
  @ApiUnauthorizedResponse({ description: 'Not authenticated' })
  async me(@CurrentUser() user: PublicUser) {
    return user;
  }

  @Patch('me/settings')
  @ApiOperation({ summary: 'Change language or theme' })
  @UseGuards(AuthGuard)
  @ApiBody({ schema: settingsBody })
  @ApiCookieAuth()
  @ApiOkResponse({ schema: userSchema })
  @ApiUnauthorizedResponse({ description: 'Not authenticated' })
  @ApiBadRequestResponse({ description: 'Invalid request body' })
  async updateSettings(
    @CurrentUser() user: { id: string },
    @Body() body: unknown,
  ) {
    const input = parseBody(settingsSchema, body);
    return this.auth.updateSettings(user.id, {
      locale: input.locale,
      theme: input.theme,
    });
  }

  @Patch('me/preferences')
  @ApiOperation({ summary: 'Save budget and priorities' })
  @UseGuards(AuthGuard)
  @ApiBody({ schema: preferencesBody })
  @ApiCookieAuth()
  @ApiOkResponse({ schema: userSchema })
  @ApiUnauthorizedResponse({ description: 'Not authenticated' })
  @ApiBadRequestResponse({ description: 'Invalid request body' })
  async updatePreferences(
    @CurrentUser() user: { id: string },
    @Body() body: unknown,
  ) {
    const prefs = parseBody(preferencesSchema, body);
    return this.auth.savePreferences(user.id, prefs);
  }
}
