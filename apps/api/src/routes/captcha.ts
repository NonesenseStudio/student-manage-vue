import { Hono } from "hono";
import { createCaptcha } from "../services/captcha";
import type { Bindings } from "../types/bindings";

export const captchaRoutes = new Hono<{ Bindings: Bindings }>();

captchaRoutes.get("/", async (c) => {
  c.header("Cache-Control", "no-store");
  const ip = c.req.header("CF-Connecting-IP") ?? "local";
  const limit = await c.env.AUTH_RATE_LIMITER.limit({ key: `captcha:${ip}` });
  if (!limit.success)
    return c.json({ error: "验证码请求过于频繁，请稍后再试。" }, 429);

  return c.json(await createCaptcha(c.env.DB));
});
