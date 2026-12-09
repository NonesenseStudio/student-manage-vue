import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import {
  createLoginSession,
  getBearerToken,
  getSessionUser,
  revokeSession,
} from "../services/auth";
import {
  captchaCodePattern,
  captchaIdPattern,
  consumeCaptcha,
} from "../services/captcha";
import {
  hashPassword,
  isValidPasswordInput,
  usernamePattern,
  verifyPassword,
} from "../services/password";
import { userPermissions } from "../services/permissions";
import type { Bindings } from "../types/bindings";

export const authRoutes = new Hono<{
  Bindings: Bindings;
  Variables: { jwtSecret: string };
}>();

authRoutes.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  const secret = c.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    return c.json({ error: "登录服务尚未配置。" }, 503);
  }
  c.set("jwtSecret", secret);
  if (c.req.method === "POST") {
    const site = c.req.header("Sec-Fetch-Site");
    if (site && site !== "same-origin" && site !== "none") {
      return c.json({ error: "不允许跨站请求。" }, 403);
    }
    if (
      c.req.header("Content-Type")?.split(";")[0]?.trim().toLowerCase() !==
      "application/json"
    ) {
      return c.json({ error: "请求需使用 JSON 格式。" }, 415);
    }
  }
  await next();
});

authRoutes.post(
  "/login",
  bodyLimit({
    maxSize: 8192,
    onError: (c) => c.json({ error: "登录请求过大。" }, 413),
  }),
  async (c) => {
    const secret = c.get("jwtSecret");
    const pepper = c.env.PASSWORD_PEPPER;
    if (!pepper || pepper.length < 32 || pepper === secret) {
      return c.json({ error: "登录服务尚未配置。" }, 503);
    }

    const body: unknown = await c.req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return c.json({ error: "请填写用户名、密码和验证码。" }, 400);
    }
    const { username, password, captchaId, captcha } = body as Record<
      string,
      unknown
    >;
    const loginName = typeof username === "string" ? username.trim() : "";
    const captchaCode =
      typeof captcha === "string" ? captcha.trim().toUpperCase() : "";
    if (!usernamePattern.test(loginName) || !isValidPasswordInput(password)) {
      return c.json({ error: "用户名或密码格式不正确。" }, 400);
    }
    if (
      typeof captchaId !== "string" ||
      !captchaIdPattern.test(captchaId) ||
      !captchaCodePattern.test(captchaCode)
    ) {
      return c.json({ error: "请填写图片中的四位验证码。" }, 400);
    }

    const ip = c.req.header("CF-Connecting-IP") ?? "local";
    const limits = await Promise.all([
      c.env.AUTH_RATE_LIMITER.limit({ key: `login-ip:${ip}` }),
      c.env.AUTH_RATE_LIMITER.limit({
        key: `login-user:${loginName.toLowerCase()}`,
      }),
    ]);
    if (limits.some((limit) => !limit.success)) {
      return c.json({ error: "登录尝试过于频繁，请稍后再试。" }, 429);
    }
    if (!(await consumeCaptcha(c.env.DB, captchaId, captchaCode))) {
      return c.json({ error: "验证码错误或已失效，请重试。" }, 400);
    }

    const session = await createLoginSession(c.env.DB, {
      username: loginName,
      password,
      pepper,
      secret,
      previousToken: getBearerToken(c.req.header("Authorization")),
    });
    if (!session) return c.json({ error: "用户名或密码错误。" }, 401);
    const permissions = session.user.mustChangePassword
      ? []
      : await userPermissions(c.env.DB, session.user);
    return c.json({
      user: { ...session.user, permissions },
      token: session.token,
    });
  },
);

authRoutes.get("/me", async (c) => {
  const session = await getSessionUser(
    c.env.DB,
    getBearerToken(c.req.header("Authorization")),
    c.get("jwtSecret"),
  );
  if (session.state === "missing") return c.json({ error: "请先登录。" }, 401);
  if (session.state === "expired")
    return c.json({ error: "登录已失效，请重新登录。" }, 401);
  const permissions = session.user.mustChangePassword
    ? []
    : await userPermissions(c.env.DB, session.user);
  return c.json({ user: { ...session.user, permissions } });
});

authRoutes.post("/password", bodyLimit({ maxSize: 16384 }), async (c) => {
  const secret = c.get("jwtSecret");
  const session = await getSessionUser(
    c.env.DB,
    getBearerToken(c.req.header("Authorization")),
    secret,
  );
  if (session.state !== "active") return c.json({ error: "请先登录。" }, 401);
  const pepper = c.env.PASSWORD_PEPPER;
  if (!pepper || pepper.length < 32 || pepper === secret)
    return c.json({ error: "登录服务尚未配置。" }, 503);
  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  const current = body?.currentPassword;
  const password = body?.password;
  if (
    !isValidPasswordInput(current) ||
    !isValidPasswordInput(password) ||
    password.length < 8 ||
    current === password
  )
    return c.json({ error: "新密码至少 8 个字符，且须与当前密码不同。" }, 400);
  const limit = await c.env.AUTH_RATE_LIMITER.limit({
    key: `password:${session.user.id}`,
  });
  if (!limit.success)
    return c.json({ error: "操作过于频繁，请稍后再试。" }, 429);
  const account = await c.env.DB.prepare(
    "SELECT password_hash FROM users WHERE id = ? AND disabled = 0",
  )
    .bind(session.user.id)
    .first<{ password_hash: string }>();
  if (
    !account ||
    !(await verifyPassword(current, account.password_hash, pepper))
  )
    return c.json({ error: "当前密码不正确。" }, 400);
  const hash = await hashPassword(password, pepper);
  const result = await c.env.DB.prepare(
    "UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ? AND password_hash = ? AND disabled = 0 RETURNING id",
  )
    .bind(hash, session.user.id, account.password_hash)
    .first();
  return result
    ? c.body(null, 204)
    : c.json({ error: "账号状态已变化，请重新登录。" }, 409);
});

authRoutes.post("/logout", async (c) => {
  const token = getBearerToken(c.req.header("Authorization"));
  const session = await getSessionUser(c.env.DB, token, c.get("jwtSecret"));
  if (session.state !== "active") return c.json({ error: "请先登录。" }, 401);
  await revokeSession(c.env.DB, token, c.get("jwtSecret"));
  return c.body(null, 204);
});
