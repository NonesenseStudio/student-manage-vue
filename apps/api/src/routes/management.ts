import { audited } from "../services/audit";
import { Hono } from "hono";
import {
  access,
  cleanText,
  jsonBody,
  managementBodyLimit,
  pagination,
  type SignedIn,
} from "./access";

export const managementRoutes = new Hono<SignedIn>();
managementRoutes.use("/roles/*", managementBodyLimit);
const codePattern = /^[a-zA-Z][a-zA-Z0-9_.-]{0,63}$/;

async function menuInput(db: D1Database, value: unknown) {
  if (
    !Array.isArray(value) ||
    value.some((id) => !cleanText(id, 100)) ||
    new Set(value).size !== value.length
  )
    return null;
  if (!value.length) return [];
  const result = await db
    .prepare(
      "SELECT COUNT(*) AS count FROM menus WHERE id IN (SELECT value FROM json_each(?))",
    )
    .bind(JSON.stringify(value))
    .first<{ count: number }>();
  return result?.count === value.length ? (value as string[]) : null;
}

function writeMenuGrants(db: D1Database, id: string, menuIds: string[]) {
  return db
    .prepare(
      "INSERT INTO role_menus (role_id, menu_id) SELECT ?, value FROM json_each(?) WHERE true ON CONFLICT(role_id,menu_id) DO NOTHING",
    )
    .bind(id, JSON.stringify(menuIds));
}

managementRoutes.post("/roles/page", access("system:role:list"), async (c) => {
  const body = await jsonBody(c.req);
  if (!body) return c.json({ error: "查询参数不正确。" }, 400);
  const paging = pagination(body.page, body.pageSize);
  if (!paging || (body.name != null && typeof body.name !== "string"))
    return c.json({ error: "查询参数不正确。" }, 400);
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (name.length > 100) return c.json({ error: "查询参数不正确。" }, 400);
  const count = await c.env.DB.prepare(
    "SELECT COUNT(*) AS total FROM roles WHERE ? = '' OR instr(lower(name), lower(?)) > 0",
  )
    .bind(name, name)
    .first<{ total: number }>();
  const rows = await c.env.DB.prepare(
    "SELECT id, code, name, description, builtin FROM roles WHERE ? = '' OR instr(lower(name), lower(?)) > 0 ORDER BY builtin DESC, code LIMIT ? OFFSET ?",
  )
    .bind(name, name, paging.limit, paging.offset)
    .all();
  return c.json({
    items: rows.results,
    total: count?.total ?? 0,
    page: paging.page,
    pageSize: paging.limit,
  });
});
managementRoutes.get("/roles/:id", access("system:role:list"), async (c) => {
  const id = c.req.param("id");
  const role = await c.env.DB.prepare(
    "SELECT id, code, name, description, builtin,version FROM roles WHERE id = ?",
  )
    .bind(id)
    .first();
  if (!role) return c.json({ error: "角色不存在。" }, 404);
  const { results } = await c.env.DB.prepare(
    "SELECT menu_id AS id FROM role_menus WHERE role_id = ?",
  )
    .bind(id)
    .all<{ id: string }>();
  return c.json({ role: { ...role, menuIds: results.map((row) => row.id) } });
});
managementRoutes.post("/roles", access("system:role:add"), async (c) => {
  const body = await jsonBody(c.req);
  const menuIds = await menuInput(c.env.DB, body?.menuIds ?? []);
  if (
    !body ||
    typeof body.code !== "string" ||
    !codePattern.test(body.code) ||
    !cleanText(body.name, 100) ||
    !menuIds ||
    "permissions" in body ||
    (body.description !== undefined &&
      (typeof body.description !== "string" || body.description.length > 500))
  )
    return c.json({ error: "角色信息不正确。" }, 400);
  const id = crypto.randomUUID();
  try {
    await audited(c.env.DB, c.get("user"), [
      c.env.DB.prepare(
        "INSERT INTO roles (id, code, name, description) VALUES (?, ?, ?, ?)",
      ).bind(id, body.code, body.name.trim(), body.description ?? ""),
      writeMenuGrants(c.env.DB, id, menuIds),
    ]);
  } catch (error) {
    if (String(error).includes("role stale"))
      return c.json(
        { error: "角色已被其他人修改，请重新打开后核对权限。" },
        409,
      );
    return c.json({ error: "角色编码已存在，或菜单权限已变更。" }, 409);
  }
  return c.json(
    {
      role: {
        id,
        code: body.code,
        name: (body.name as string).trim(),
        description: body.description ?? "",
        builtin: 0,
        menuIds,
      },
    },
    201,
  );
});
managementRoutes.put("/roles/:id", access("system:role:edit"), async (c) => {
  const id = c.req.param("id"),
    body = await jsonBody(c.req);
  const current = await c.env.DB.prepare(
    "SELECT id, code, builtin FROM roles WHERE id = ?",
  )
    .bind(id)
    .first<{ id: string; code: string; builtin: number }>();
  if (!current) return c.json({ error: "角色不存在。" }, 404);
  if (current.builtin && c.get("user").role !== "admin")
    return c.json({ error: "仅管理员可修改内置角色。" }, 403);
  if (id === "admin" && Array.isArray(body?.menuIds)) {
    const required = await c.env.DB.prepare(
      "SELECT menu_id FROM role_menus WHERE role_id='admin' AND menu_id IN ('manage-menus','btn-menu-add','btn-menu-edit','btn-menu-remove','roles','btn-role-edit')",
    ).all<{ menu_id: string }>();
    const selected = new Set(body.menuIds);
    if (required.results.some((m) => !selected.has(m.menu_id)))
      return c.json({ error: "请保留管理员恢复菜单和角色所需的权限。" }, 400);
  }
  const menuIds =
    body?.menuIds === undefined
      ? undefined
      : await menuInput(c.env.DB, body.menuIds);
  if (
    !body ||
    typeof body.code !== "string" ||
    !codePattern.test(body.code) ||
    !cleanText(body.name, 100) ||
    typeof body.description !== "string" ||
    body.description.length > 500 ||
    !Number.isSafeInteger(body.version) ||
    (current.builtin && body.code !== current.code) ||
    "permissions" in body ||
    menuIds === null
  )
    return c.json({ error: "角色信息不正确，或包含不可分配的权限。" }, 400);
  try {
    await audited(c.env.DB, c.get("user"), [
      c.env.DB.prepare(
        "UPDATE roles SET code = ?, name = ?, description = ?,version=?+1 WHERE id = ?",
      ).bind(body.code, body.name.trim(), body.description, body.version, id),
      ...(menuIds === undefined
        ? []
        : [
            c.env.DB.prepare(
              "DELETE FROM role_menus WHERE role_id = ? AND menu_id NOT IN (SELECT value FROM json_each(?))",
            ).bind(id, JSON.stringify(menuIds)),
            writeMenuGrants(c.env.DB, id, menuIds),
          ]),
    ]);
  } catch {
    return c.json({ error: "角色编码已存在，或菜单权限已变更。" }, 409);
  }
  return c.json({
    role: {
      id,
      code: body.code,
      name: (body.name as string).trim(),
      description: body.description,
      builtin: current.builtin,
    },
  });
});
managementRoutes.delete(
  "/roles/:id",
  access("system:role:remove"),
  async (c) => {
    const id = c.req.param("id");
    const role = await c.env.DB.prepare(
      "SELECT builtin FROM roles WHERE id = ?",
    )
      .bind(id)
      .first<{ builtin: number }>();
    if (!role) return c.json({ error: "角色不存在。" }, 404);
    if (role.builtin) return c.json({ error: "内置角色不可删除。" }, 409);
    try {
      await audited(c.env.DB, c.get("user"), [
        c.env.DB.prepare("DELETE FROM roles WHERE id = ?").bind(id),
      ]);
    } catch {
      return c.json({ error: "角色仍被用户使用，无法删除。" }, 409);
    }
    return c.body(null, 204);
  },
);
