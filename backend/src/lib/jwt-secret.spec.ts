import { assertJwtSecret, DEV_JWT_SECRET } from './jwt-secret';

describe('assertJwtSecret', () => {
  it('rejects a missing or default secret in production', () => {
    expect(() => assertJwtSecret({ NODE_ENV: 'production' })).toThrow('JWT_SECRET');
    expect(() =>
      assertJwtSecret({ NODE_ENV: 'production', JWT_SECRET: DEV_JWT_SECRET }),
    ).toThrow('JWT_SECRET');
  });

  it('accepts a private secret in production and the default elsewhere', () => {
    expect(() =>
      assertJwtSecret({ NODE_ENV: 'production', JWT_SECRET: 'a-private-value' }),
    ).not.toThrow();
    expect(() => assertJwtSecret({ NODE_ENV: 'development' })).not.toThrow();
  });
});
