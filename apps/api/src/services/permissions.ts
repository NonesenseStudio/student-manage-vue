import { isPermission, type Permission } from "../../../../shared/permissions";
import type { User } from "./auth";

export const activeMenus = `WITH RECURSIVE active AS (
  SELECT * FROM menus WHERE enabled = 1 AND parent_id IS NULL
  UNION ALL
  SELECT m.* FROM menus m JOIN active a ON m.parent_id = a.id WHERE m.enabled = 1
)`;

export async function userMenuGrants(
  db: D1Database,
  user: Pick<User, "id" | "role">,
) {
  const statement = db
    .prepare(
      activeMenus +
        ` SELECT DISTINCT m.id, m.permission
        FROM active m JOIN role_menus rm ON rm.menu_id = m.id
        JOIN user_roles ur ON ur.role_id = rm.role_id
        JOIN roles r ON r.id = ur.role_id
        WHERE ur.user_id = ? AND (r.builtin = 0 OR r.id = ?)`,
    )
    .bind(user.id, user.role);
  const { results } = await statement.all<{ id: string; permission: string }>();
  return results.filter((row): row is { id: string; permission: Permission } =>
    isPermission(row.permission),
  );
}

export async function userPermissions(
  db: D1Database,
  user: Pick<User, "id" | "role">,
) {
  const grants = await userMenuGrants(db, user);
  return [...new Set(grants.map(({ permission }) => permission))];
}
