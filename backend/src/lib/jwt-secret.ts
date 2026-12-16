export const DEV_JWT_SECRET = 'dev-only-change-me';

/** Refuse to start in production with a missing or publicly known signing key. */
export function assertJwtSecret(env: NodeJS.ProcessEnv = process.env): void {
  if (env.NODE_ENV !== 'production') return;
  if (!env.JWT_SECRET || env.JWT_SECRET === DEV_JWT_SECRET) {
    throw new Error('JWT_SECRET must be set to a private value in production');
  }
}
