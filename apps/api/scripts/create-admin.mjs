import { spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { hashPassword, usernamePattern } from "../src/services/password.ts";

const [inputUsername = "admin", ...extraArgs] = process.argv.slice(2);
const username = inputUsername.trim();
if (!usernamePattern.test(username) || extraArgs.length) {
  console.error(
    "用法：pnpm --dir apps/api create-admin [用户名]，用户名可包含字母、数字、点、下划线和连字符。",
  );
  process.exit(1);
}

const apiDirectory = fileURLToPath(new URL("../", import.meta.url));
const envFile = new URL("../.dev.vars", import.meta.url);
const wrangler = new URL(
  "../node_modules/wrangler/bin/wrangler.js",
  import.meta.url,
);

try {
  const secrets = `JWT_SECRET=${randomBytes(32).toString("hex")}\nPASSWORD_PEPPER=${randomBytes(32).toString("hex")}\n`;
  writeFileSync(envFile, secrets, { flag: "wx", mode: 0o600 });
} catch (error) {
  if (error.code !== "EEXIST") throw error;
}

const { JWT_SECRET: secret, PASSWORD_PEPPER: pepper } = parseEnv(
  readFileSync(envFile, "utf8"),
);
if (
  !secret ||
  secret.length < 32 ||
  !pepper ||
  pepper.length < 32 ||
  secret === pepper
) {
  console.error(
    "请在 apps/api/.dev.vars 中配置两个独立的至少 32 字符的随机密钥 JWT_SECRET 和 PASSWORD_PEPPER。",
  );
  process.exit(1);
}

const password = randomBytes(24).toString("base64url");
const hash = await hashPassword(password, pepper);
const userId = randomUUID();
const sql = `INSERT INTO users (id, username, password_hash, role)
  VALUES ('${userId}', '${username}', '${hash}', 'admin');
  INSERT INTO user_roles (user_id, role_id) VALUES ('${userId}', 'admin')`;
const result = spawnSync(
  process.execPath,
  [
    fileURLToPath(wrangler),
    "d1",
    "execute",
    "DB",
    "--local",
    "--json",
    "--command",
    sql,
  ],
  { cwd: apiDirectory, encoding: "utf8" },
);

if (result.status !== 0) {
  const details = String(
    result.stderr || result.stdout || result.error || "",
  ).replaceAll(hash, "[已隐藏]");
  console.error(details.trim());
  console.error(
    "本地管理员创建失败。请确认本地迁移已应用，并使用未注册的用户名。",
  );
  process.exit(1);
}

console.log(`本地管理员用户名：${username}\n本地管理员密码：${password}`);
