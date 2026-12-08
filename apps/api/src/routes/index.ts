import { Hono } from "hono";
import type { Bindings } from "../types/bindings";
import { authRoutes } from "./auth";
import { captchaRoutes } from "./captcha";
import { managementRoutes } from "./management";

export const apiRoutes = new Hono<{ Bindings: Bindings }>();

apiRoutes.get("/health", (c) => c.json({ ok: true }));
apiRoutes.route("/captcha", captchaRoutes);
apiRoutes.route("/auth", authRoutes);
apiRoutes.route("/", managementRoutes);
