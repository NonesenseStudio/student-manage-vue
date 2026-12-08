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
import { isValidPasswordInput, usernamePattern } from "../services/password";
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
    return c.json({ user: session.user, token: session.token });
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
  return c.json({ user: session.user });
});

authRoutes.post("/logout", async (c) => {
  const token = getBearerToken(c.req.header("Authorization"));
  const session = await getSessionUser(c.env.DB, token, c.get("jwtSecret"));
  if (session.state !== "active") return c.json({ error: "请先登录。" }, 401);
  await revokeSession(c.env.DB, token, c.get("jwtSecret"));
  return c.body(null, 204);
});
