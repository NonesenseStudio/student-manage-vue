export const captchaIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const captchaCodePattern = new RegExp(`^[${alphabet}]{4}$`);

async function hashCaptcha(id: string, code: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${id}:${code}`),
  );
  return Array.from(new Uint8Array(digest), (value) =>
    value.toString(16).padStart(2, "0"),
  ).join("");
}

export async function consumeCaptcha(db: D1Database, id: string, code: string) {
  const captcha = await db
    .prepare(
      "DELETE FROM captchas WHERE id = ? RETURNING code_hash, expires_at",
    )
    .bind(id)
    .first<{ code_hash: string; expires_at: number }>();
  return (
    captcha !== null &&
    captcha.expires_at > Date.now() &&
    captcha.code_hash === (await hashCaptcha(id, code))
  );
}

export async function createCaptcha(db: D1Database) {
  const random = crypto.getRandomValues(new Uint8Array(4));
  const code = Array.from(
    random,
    (value) => alphabet[value % alphabet.length],
  ).join("");
  const id = crypto.randomUUID();
  const hash = await hashCaptcha(id, code);
  const expiresAt = Date.now() + 5 * 60 * 1000;
  await db.batch([
    db.prepare("DELETE FROM captchas WHERE expires_at <= ?").bind(Date.now()),
    db
      .prepare(
        "INSERT INTO captchas (id, code_hash, expires_at) VALUES (?, ?, ?)",
      )
      .bind(id, hash, expiresAt),
  ]);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="126" height="40" viewBox="0 0 126 40"><rect width="126" height="40" fill="#eef4fb"/><path d="M0 30 Q35 0 70 25 T126 10 M0 12 Q50 38 126 18" fill="none" stroke="#b5c9df"/><text x="63" y="28" text-anchor="middle" font-family="monospace" font-size="23" font-weight="bold" letter-spacing="5" fill="#284d79">${code}</text></svg>`;
  return { id, image: `data:image/svg+xml;base64,${btoa(svg)}`, expiresAt };
}
