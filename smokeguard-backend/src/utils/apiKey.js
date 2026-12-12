import crypto from 'crypto';

export const hashApiKey = (plainKey) => crypto.createHash('sha256').update(plainKey).digest('hex');

export const generateApiKeyPair = (prefix) => {
  const plainKey = `${prefix}_${crypto.randomBytes(24).toString('hex')}`;
  return { plainKey, keyHash: hashApiKey(plainKey) };
};
