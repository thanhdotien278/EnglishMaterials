import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';

export const ENCRYPTED_SECRET_PREFIX = 'enc:v1:';
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const MIN_SECRET_LENGTH = 16;
const DEV_FALLBACK_SECRET =
  'english-materials-local-dev-settings-encryption-key-v1';

function deriveEncryptionKey(): Buffer {
  const explicitKey = process.env.SETTINGS_ENCRYPTION_KEY?.trim() ?? '';
  if (explicitKey.length > 0) {
    if (explicitKey.length < MIN_SECRET_LENGTH) {
      throw new Error('SETTINGS_ENCRYPTION_KEY_TOO_SHORT');
    }
    return createHash('sha256').update(explicitKey).digest();
  }

  const authSecret = process.env.BETTER_AUTH_SECRET?.trim() ?? '';
  if (authSecret.length < MIN_SECRET_LENGTH) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('SETTINGS_ENCRYPTION_KEY_MISSING');
    }
    return createHash('sha256').update(DEV_FALLBACK_SECRET).digest();
  }

  return createHash('sha256').update(authSecret).digest();
}

export function isEncryptedSecretValue(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith(ENCRYPTED_SECRET_PREFIX);
}

/**
 * Encrypts a sensitive setting value using AES-256-GCM with a random 12-byte IV.
 */
export function encryptSecret(plaintext: string): string {
  const key = deriveEncryptionKey();
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `${ENCRYPTED_SECRET_PREFIX}${iv.toString('base64url')}:${authTag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

/**
 * Decrypts a stored AES-256-GCM secret. Returns null on malformed or tampered input (fail-closed).
 */
export function decryptSecret(ciphertext: string): string | null {
  if (!isEncryptedSecretValue(ciphertext)) {
    return null;
  }

  const rest = ciphertext.slice(ENCRYPTED_SECRET_PREFIX.length);
  const parts = rest.split(':');
  if (parts.length !== 3) {
    return null;
  }

  const [ivB64, tagB64, dataB64] = parts;
  if (!ivB64 || !tagB64 || !dataB64) {
    return null;
  }

  try {
    const iv = Buffer.from(ivB64, 'base64url');
    const authTag = Buffer.from(tagB64, 'base64url');
    const data = Buffer.from(dataB64, 'base64url');

    if (iv.length !== IV_BYTES || authTag.length !== AUTH_TAG_BYTES) {
      return null;
    }

    const key = deriveEncryptionKey();
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([
      decipher.update(data),
      decipher.final(),
    ]).toString('utf8');

    return decrypted;
  } catch {
    return null;
  }
}

/**
 * Produces a non-sensitive preview mask (last 4 chars when length >= 8).
 */
export function maskApiKeyPreview(plainKey: string): string {
  const trimmed = plainKey.trim();
  if (!trimmed) {
    return '';
  }
  if (trimmed.length >= 8) {
    return `••••${trimmed.slice(-4)}`;
  }
  return '••••';
}
