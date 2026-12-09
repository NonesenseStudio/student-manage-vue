import { sign, verify } from "hono/jwt";
import { verifyPassword } from "./password";

export type User = {
  id: string;
  username: string;
  role: "admin" | "teacher" | "student";
  mustChangePassword: number;
};

type LoginInput = {
  username: string;
  password: string;
  pepper: string;
  secret: string;
  previousToken: string | undefined;
};

export const sessionSeconds = 60 * 60;
const issuer = "student-manage";
const audience = "student-manage-api";

export function getBearerToken(authorization: string | undefined) {
  return authorization?.match(/^Bearer[\t ]+([^\s,]+)$/i)?.[1];
}

async function readSession(token: string | undefined, secret: string) {
  if (!token) return null;
  try {
    const { sub, jti, exp } = await verify(token, secret, {
      alg: "HS256",
      iss: issuer,
      aud: audience,
    });
    if (
      typeof sub === "string" &&
      typeof jti === "string" &&
      typeof exp === "number"
    ) {
      return { userId: sub, sessionId: jti };
    }
  } catch {
    return null;
  }
  return null;
}

export async function createLoginSession(db: D1Database, input: LoginInput) {
  const { username, password, pepper, secret, previousToken } = input;
  const account = await db
    .prepare(
      "SELECT id, username, role, must_change_password AS mustChangePassword, password_hash FROM users WHERE username = ? AND disabled = 0",
    )
    .bind(username)
    .first<User & { password_hash: string }>();
  const valid = await verifyPassword(password, account?.password_hash, pepper);
  if (!account || !valid) return null;

  const { id, role, username: savedUsername, mustChangePassword } = account;
  const sessionId = crypto.randomUUID();
  const issuedAt = Math.floor(Date.now() / 1000);
  const expiresAt = issuedAt + sessionSeconds;
  const token = await sign(
    {
      sub: id,
      jti: sessionId,
      iss: issuer,
      aud: audience,
      iat: issuedAt,
      exp: expiresAt,
    },
    secret,
    "HS256",
  );
  const previousSession = await readSession(previousToken, secret);
  const [, created] = await db.batch([
    db.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(Date.now()),
    db
      .prepare(
        `
      INSERT INTO sessions (id, user_id, expires_at)
      SELECT ?, id, ? FROM users WHERE id = ? AND disabled = 0 AND password_hash = ?
    `,
      )
      .bind(sessionId, expiresAt * 1000, id, account.password_hash),
    db
      .prepare(
        `
      DELETE FROM sessions WHERE id = ? AND user_id = ?
        AND EXISTS (SELECT 1 FROM sessions WHERE id = ?)
    `,
      )
      .bind(
        previousSession?.sessionId ?? null,
        previousSession?.userId ?? null,
        sessionId,
      ),
  ]);
  if (created.meta.changes !== 1) return null;
  return {
    token,
    user: { id, username: savedUsername, role, mustChangePassword },
  };
}

export async function getSessionUser(
  db: D1Database,
  token: string | undefined,
  secret: string,
) {
  const session = await readSession(token, secret);
  if (!session) return { state: "missing" } as const;

  const user = await db
    .prepare(
      `
    SELECT users.id, users.username, users.role, users.must_change_password AS mustChangePassword
    FROM sessions JOIN users ON users.id = sessions.user_id
    WHERE sessions.id = ? AND users.id = ? AND sessions.expires_at > ? AND users.disabled = 0
  `,
    )
    .bind(session.sessionId, session.userId, Date.now())
    .first<User>();
  if (!user) return { state: "expired" } as const;
  return { state: "active", user } as const;
}

export async function revokeSession(
  db: D1Database,
  token: string | undefined,
  secret: string,
) {
  const session = await readSession(token, secret);
  if (session) {
    await db
      .prepare("DELETE FROM sessions WHERE id = ? AND user_id = ?")
      .bind(session.sessionId, session.userId)
      .run();
  }
}
