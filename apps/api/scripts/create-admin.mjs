import { spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, parseEnv } from "node:util";
import { hashPassword, usernamePattern } from "../src/services/password.ts";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    remote: { type: "boolean" },
    config: { type: "string" },
    "reset-password": { type: "boolean" },
    disable: { type: "boolean" },
  },
});
const username = (positionals[0] ?? "admin").trim();
const { remote, config, disable, "reset-password": resetPassword } = values;
if (
  !usernamePattern.test(username) ||
  positionals.length > 1 ||
  ((resetPassword || disable || remote) && positionals.length !== 1) ||
  (resetPassword && disable)
) {
  console.error(
    "用法：pnpm --dir apps/api create-admin [用户名] [--remote] [--config 路径] [--reset-password | --disable]",
  );
  process.exit(1);
}
const apiDirectory = fileURLToPath(new URL("../", import.meta.url));
const configPath = config ? resolve(apiDirectory, config) : null;
const envFile = resolve(
  configPath ? dirname(configPath) : apiDirectory,
  ".dev.vars",
);
const wrangler = new URL(
  "../node_modules/wrangler/bin/wrangler.js",
  import.meta.url,
);

let password;
let hash;
if (!disable) {
  let pepper = process.env.PASSWORD_PEPPER;
  if (!remote) {
    try {
      const jwt = randomBytes(32).toString("hex");
      const localPepper = randomBytes(32).toString("hex");
      writeFileSync(
        envFile,
        "JWT_SECRET=" + jwt + "\nPASSWORD_PEPPER=" + localPepper + "\n",
        {
          flag: "wx",
          mode: 0o600,
        },
      );
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
    const local = parseEnv(readFileSync(envFile, "utf8"));
    pepper = local.PASSWORD_PEPPER;
    if (
      !local.JWT_SECRET ||
      local.JWT_SECRET.length < 32 ||
      local.JWT_SECRET === pepper
    ) {
      console.error(
        "请在 apps/api/.dev.vars 中配置独立的 JWT_SECRET 和 PASSWORD_PEPPER。",
      );
      process.exit(1);
    }
  }
  if (!pepper || pepper.length < 32) {
    console.error(
      "请提供与目标 Worker 一致的 PASSWORD_PEPPER，长度至少为 32 个字符。",
    );
    process.exit(1);
  }
  password = randomBytes(24).toString("base64url");
  hash = await hashPassword(password, pepper);
}

const id = randomUUID();
const admin = "username = '" + username + "' AND role = 'admin'";
let sql;
if (disable) {
  sql =
    "UPDATE users SET disabled = 1 WHERE " +
    admin +
    " AND disabled = 0" +
    " AND EXISTS (SELECT 1 FROM users WHERE role = 'admin' AND disabled = 0 AND username <> '" +
    username +
    "') RETURNING username";
} else if (resetPassword) {
  sql =
    "UPDATE users SET must_change_password = 1, password_hash = '" +
    hash +
    "' WHERE " +
    admin +
    " AND disabled = 0 RETURNING username";
} else {
  sql =
    "INSERT INTO users (id, username, password_hash, role, must_change_password)" +
    " VALUES ('" +
    id +
    "', '" +
    username +
    "', '" +
    hash +
    "', 'admin', 1)" +
    " ON CONFLICT(username) DO NOTHING RETURNING username;" +
    " INSERT INTO user_roles (user_id, role_id) SELECT id, 'admin' FROM users WHERE id = '" +
    id +
    "';" +
    " SELECT role FROM users WHERE username = '" +
    username +
    "'";
}
const result = spawnSync(
  process.execPath,
  [
    fileURLToPath(wrangler),
    "d1",
    "execute",
    "DB",
    remote ? "--remote" : "--local",
    ...(configPath ? ["--config", configPath] : []),
    "--json",
    "--command",
    sql,
  ],
  { cwd: apiDirectory, encoding: "utf8" },
);
if (result.status !== 0) {
  const details = String(result.stderr || result.stdout || result.error || "");
  console.error(
    hash ? details.trim().replaceAll(hash, "[已隐藏]") : details.trim(),
  );
  console.error("管理员操作失败。请确认数据库配置正确，并已应用迁移。");
  process.exit(1);
}

const [write, , existing] = JSON.parse(result.stdout);
if (write?.results?.length === 1) {
  console.log(
    disable
      ? "已停用管理员 " + username
      : "管理员登录名：" + username + "\n临时密码：" + password,
  );
} else if (
  !disable &&
  !resetPassword &&
  existing?.results?.[0]?.role === "admin"
) {
  console.log("管理员账号已存在：" + username);
} else {
  console.error(
    disable
      ? "账号不可停用。请确认该账号已启用且还有其他启用的管理员。"
      : resetPassword
        ? "找不到已启用的管理员账号。"
        : "该登录名已被其他账号使用。",
  );
  process.exitCode = 1;
}
