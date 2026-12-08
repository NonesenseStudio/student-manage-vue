const encoder = new TextEncoder();
const algorithm = "pbkdf2-sha256";
// Cloudflare's hosted Web Crypto limits PBKDF2 to 100,000 iterations.
const iterations = 100_000;
const hashPattern = /^pbkdf2-sha256\$100000\$([\da-f]{32})\$([\da-f]{64})$/;

export const usernamePattern = /^[a-zA-Z0-9_.-]{1,64}$/;
export const maxPasswordBytes = 1024;

export function isValidPasswordInput(password: unknown): password is string {
  return (
    typeof password === "string" &&
    password.length > 0 &&
    password.length <= maxPasswordBytes &&
    encoder.encode(password).byteLength <= maxPasswordBytes
  );
}

function toHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

function fromHex(hex: string) {
  return Uint8Array.from(hex.match(/../g) ?? [], (byte) =>
    Number.parseInt(byte, 16),
  );
}

async function derivePassword(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  pepper: string,
) {
  const pepperKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(pepper),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const input = await crypto.subtle.sign(
    "HMAC",
    pepperKey,
    encoder.encode(password),
  );
  const key = await crypto.subtle.importKey("raw", input, "PBKDF2", false, [
    "deriveBits",
  ]);
  return crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    key,
    256,
  );
}

export async function hashPassword(password: string, pepper: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derivePassword(password, salt, pepper);
  return `${algorithm}$${iterations}$${toHex(salt)}$${toHex(new Uint8Array(hash))}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string | undefined,
  pepper: string,
) {
  const parsed = storedHash?.match(hashPattern);
  const [, salt, expected] = parsed ?? ["", "0".repeat(32), "0".repeat(64)];
  const actual = await derivePassword(password, fromHex(salt), pepper);
  return (
    crypto.subtle.timingSafeEqual(actual, fromHex(expected)) && Boolean(parsed)
  );
}
