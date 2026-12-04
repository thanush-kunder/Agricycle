const DEV_FALLBACK_SECRET = 'agricycle_default_secret_dev';
const INSECURE_PLACEHOLDERS = new Set([
  DEV_FALLBACK_SECRET,
  'agricycle_super_secret_jwt_key_for_development',
  'changeme',
  'secret',
]);

/**
 * Returns the JWT signing/verification secret.
 * Requires a strong, explicit JWT_SECRET in production while keeping a fallback for local dev/test.
 * @returns {string}
 */
export function getJwtSecret() {
  const configured = (process.env.JWT_SECRET || '').trim();
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    if (!configured || INSECURE_PLACEHOLDERS.has(configured) || configured.length < 16) {
      throw new Error(
        'JWT_SECRET environment variable must be configured with a strong secret (at least 16 characters) in production'
      );
    }
    return configured;
  }

  return configured || DEV_FALLBACK_SECRET;
}
