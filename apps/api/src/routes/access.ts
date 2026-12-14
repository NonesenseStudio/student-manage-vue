import { createMiddleware } from "hono/factory";
import { bodyLimit } from "hono/body-limit";
import { getBearerToken, getSessionUser, type User } from "../services/auth";
import { userPermissions } from "../services/permissions";
import type { Permission } from "../../../../shared/permissions";
import type { Bindings } from "../types/bindings";

export type SignedIn = { Bindings: Bindings; Variables: { user: User } };

export const access = (permission?: Permission) =>
  createMiddleware<SignedIn>(async (c, next) => {
    c.header("Cache-Control", "no-store");
    const secret = c.env.JWT_SECRET;
    if (!secret || secret.length < 32)
      return c.json({ error: "登录服务尚未配置。" }, 503);
    const session = await getSessionUser(
      c.env.DB,
      getBearerToken(c.req.header("Authorization")),
      secret,
    );
    if (session.state !== "active") return c.json({ error: "请先登录。" }, 401);
    if (session.user.mustChangePassword)
      return c.json({ error: "请先修改临时密码。" }, 403);
    if (
      permission &&
      !(await userPermissions(c.env.DB, session.user)).includes(permission)
    )
      return c.json({ error: "没有操作权限。" }, 403);
    c.set("user", session.user);
    if (!["GET", "HEAD"].includes(c.req.method)) {
      const site = c.req.header("Sec-Fetch-Site");
      if (site && site !== "same-origin" && site !== "none")
        return c.json({ error: "不允许跨站请求。" }, 403);
      if (
        ["POST", "PUT", "PATCH"].includes(c.req.method) &&
        c.req.header("Content-Type")?.split(";")[0]?.trim().toLowerCase() !==
          "application/json"
      )
        return c.json({ error: "请求需使用 JSON 格式。" }, 415);
    }
    return next();
  });

export const batchBodyLimit = bodyLimit({
  maxSize: 128 * 1024,
  onError: (c) => c.json({ error: "名单过长，请分批处理。" }, 413),
});
export const managementBodyLimit = bodyLimit({
  maxSize: 16384,
  onError: (c) => c.json({ error: "请求过大。" }, 413),
});

export function cleanText(value: unknown, max: number): value is string {
  return (
    typeof value === "string" && !!value.trim() && value.trim().length <= max
  );
}

export async function jsonBody(req: { json: () => Promise<unknown> }) {
  const value = await req.json().catch(() => null);
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function pagination(page: unknown = 1, size: unknown = 20) {
  return typeof page === "number" &&
    Number.isSafeInteger(page) &&
    page > 0 &&
    typeof size === "number" &&
    Number.isSafeInteger(size) &&
    size > 0 &&
    size <= 100 &&
    Number.isSafeInteger((page - 1) * size)
    ? { limit: size, offset: (page - 1) * size, page }
    : null;
}
