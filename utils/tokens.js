import crypto from 'crypto';

export const hashToken = (token) =>
  crypto.createHash('sha256').update(token).digest('hex');

export const createResetToken = () => {
  const raw = crypto.randomBytes(32).toString('hex');
  return {
    raw,
    hashed: hashToken(raw)
  };
};
