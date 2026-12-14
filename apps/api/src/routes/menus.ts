import { audited } from "../services/audit";
import { Hono } from "hono";
import {
  menuLayouts,
  menuPermission,
  isFixedMenu,
  type Menu,
  type MenuLayout,
  type MenuTree,
} from "../../../../shared/menu";
import { isPermission } from "../../../../shared/permissions";
import {
  access,
  cleanText,
  jsonBody,
  managementBodyLimit,
  type SignedIn,
} from "./access";
import {
  activeMenus,
  userMenuGrants,
  userPermissions,
} from "../services/permissions";

const fields =
  "id, parent_id AS parentId, type, title, name, path, component, layout, icon, sort, enabled, hidden, permission";

function withPermission(menu: Menu): Menu {
  return menu.component
    ? { ...menu, permission: menuPermission(menu.component) }
    : menu;
}

function menuTree(menus: Menu[]): MenuTree[] {
  const nodes = new Map(
    menus.map((menu) => [menu.id, { ...menu } as MenuTree]),
  );
  const roots: MenuTree[] = [];
  for (const menu of menus) {
    const node = nodes.get(menu.id)!;
    const parent = menu.parentId ? nodes.get(menu.parentId) : undefined;
    if (parent) (parent.children ??= []).push(node);
    else if (!menu.parentId) roots.push(node);
  }
  return roots;
}

function readMenu(body: Record<string, unknown> | null) {
  if (!body) return null;
  const { type, title, sort, enabled, hidden } = body;
  const parentId = body.parentId ?? null;
  const icon = body.icon ?? null;
  if (
    (type !== "group" && type !== "page" && type !== "button") ||
    !cleanText(title, 80) ||
    (parentId !== null && !cleanText(parentId, 100)) ||
    typeof sort !== "number" ||
    !Number.isSafeInteger(sort) ||
    sort < 0 ||
    sort > 9999 ||
    typeof enabled !== "boolean"
  )
    return null;

  const common = [parentId, type, title.trim()];
  if (type === "button") {
    if (!parentId || !isPermission(body.permission)) return null;
    return [
      ...common,
      null,
      null,
      null,
      null,
      null,
      sort,
      Number(enabled),
      0,
      body.permission,
    ];
  }
  if (
    typeof hidden !== "boolean" ||
    (icon !== null &&
      (typeof icon !== "string" ||
        !/^(?:folder|school|people|person|book|shield|list|settings|[A-Z][A-Za-z0-9]{0,79})$/.test(
          icon,
        )))
  )
    return null;
  const display = [icon, sort, Number(enabled), Number(hidden)];
  if (type === "group")
    return [...common, null, null, null, null, ...display, null];
  const { name, path, component, layout } = body;
  const permission =
    typeof component === "string" ? menuPermission(component) : null;
  if (
    typeof name !== "string" ||
    !/^[a-z][a-z0-9_-]{0,63}$/.test(name) ||
    typeof path !== "string" ||
    path.length > 200 ||
    !/^\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/.test(path) ||
    /^\/(api|login|change-password|403|404|500)(\/|$)/.test(path) ||
    !permission ||
    (body.permission != null && body.permission !== permission) ||
    !menuLayouts.includes(layout as MenuLayout)
  )
    return null;
  return [...common, name, path, component, layout, ...display, permission];
}

export const navigationRoutes = new Hono<SignedIn>();
navigationRoutes.use("*", access());
navigationRoutes.get("/", async (c) => {
  const [rows, grants] = await Promise.all([
    c.env.DB.prepare(
      activeMenus +
        " SELECT " +
        fields +
        " FROM active WHERE type <> 'button' ORDER BY sort, title, id",
    ).all<Menu>(),
    userMenuGrants(c.env.DB, c.get("user")),
  ]);
  const permissionsByMenu = new Map(
    grants.map(({ id, permission }) => [id, permission]),
  );
  const menus: Menu[] = [];
  const deniedPaths: string[] = [];
  for (const row of rows.results) {
    const menu = withPermission(row);
    if (
      menu.type === "group" ||
      (menu.permission && permissionsByMenu.get(menu.id) === menu.permission)
    ) {
      menus.push(menu);
    } else if (menu.path) {
      deniedPaths.push(menu.path);
    }
  }
  return c.json({ menus, tree: menuTree(menus), deniedPaths });
});

export const menuRoutes = new Hono<SignedIn>();
menuRoutes.use("*", managementBodyLimit);
menuRoutes.get("/", access("system:menu:list"), async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT " + fields + " FROM menus ORDER BY sort, title, id",
  ).all<Menu>();
  return c.json({ items: results.map(withPermission) });
});

menuRoutes.get("/tree", access(), async (c) => {
  const permissions = await userPermissions(c.env.DB, c.get("user"));
  if (
    !permissions.includes("system:menu:list") &&
    !permissions.includes("system:role:list")
  )
    return c.json({ error: "没有操作权限。" }, 403);
  const { results } = await c.env.DB.prepare(
    "SELECT " + fields + " FROM menus ORDER BY sort, title, id",
  ).all<Menu>();
  return c.json({ items: menuTree(results.map(withPermission)) });
});

menuRoutes.post("/", access("system:menu:add"), async (c) => {
  const menu = readMenu(await jsonBody(c.req));
  if (!menu) return c.json({ error: "请检查菜单类型、路由和显示设置。" }, 400);
  const id = crypto.randomUUID();
  try {
    await audited(c.env.DB, c.get("user"), [
      c.env.DB.prepare(
        "INSERT INTO menus (id, parent_id, type, title, name, path, component, layout, icon, sort, enabled, hidden, permission) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      ).bind(id, ...menu),
    ]);
  } catch {
    return c.json(
      { error: "路由名称、地址或同一页面的按钮权限已存在，或上级菜单不可用。" },
      409,
    );
  }
  return c.json({ id }, 201);
});

menuRoutes.put("/:id", access("system:menu:edit"), async (c) => {
  const id = c.req.param("id");
  if (isFixedMenu(id))
    return c.json({ error: "该菜单是固定管理功能，无法修改。" }, 400);
  const menu = readMenu(await jsonBody(c.req));
  if (!menu) return c.json({ error: "请检查菜单类型、路由和显示设置。" }, 400);
  try {
    const [result] = await audited(c.env.DB, c.get("user"), [
      c.env.DB.prepare(
        "UPDATE menus SET parent_id = ?, type = ?, title = ?, name = ?, path = ?, component = ?, layout = ?, icon = ?, sort = ?, enabled = ?, hidden = ?, permission = ? WHERE id = ?",
      ).bind(...menu, id),
    ]);
    return result.meta.changes
      ? c.body(null, 204)
      : c.json({ error: "菜单不存在。" }, 404);
  } catch {
    return c.json(
      { error: "路由名称、地址或同一页面的按钮权限已存在，或菜单层级无效。" },
      409,
    );
  }
});

menuRoutes.delete("/:id", access("system:menu:remove"), async (c) => {
  const id = c.req.param("id");
  if (isFixedMenu(id))
    return c.json({ error: "该菜单是固定管理功能，无法删除。" }, 400);
  try {
    const [result] = await audited(c.env.DB, c.get("user"), [
      c.env.DB.prepare("DELETE FROM menus WHERE id = ?").bind(id),
    ]);
    return result.meta.changes
      ? c.body(null, 204)
      : c.json({ error: "菜单不存在。" }, 404);
  } catch {
    return c.json({ error: "请先移出或删除该菜单下的子项。" }, 409);
  }
});
