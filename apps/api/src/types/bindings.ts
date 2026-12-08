export type Bindings = {
  DB: D1Database;
  AUTH_RATE_LIMITER: RateLimit;
  JWT_SECRET?: string;
  PASSWORD_PEPPER?: string;
};
