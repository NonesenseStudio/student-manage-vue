import type { User } from "./auth";

// D1 batches are transactional. The actor is visible only within this write.
export async function audited<T = Record<string, unknown>>(
  db: D1Database,
  user: User,
  statements: D1PreparedStatement[],
) {
  const results = await db.batch<T>([
    db
      .prepare("INSERT INTO audit_context(id, actor) VALUES (1, ?)")
      .bind(user.username),
    ...statements,
    db.prepare("DELETE FROM audit_context WHERE id=1"),
  ]);
  return results.slice(1, -1);
}
