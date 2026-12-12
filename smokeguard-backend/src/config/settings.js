const numberFromEnv = (name, fallback) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

// Read lazily because dotenv runs after imports are evaluated.
export const settings = {
  get offlineAfterSeconds() {
    return numberFromEnv('OFFLINE_AFTER_SECONDS', 120);
  },
  get escalateAfterMinutes() {
    return numberFromEnv('ESCALATE_AFTER_MINUTES', 5);
  },
  get retentionDays() {
    return numberFromEnv('READINGS_RETENTION_DAYS', 30);
  },
  get timeZone() {
    return process.env.APP_TIMEZONE || 'Asia/Ho_Chi_Minh';
  },
};
