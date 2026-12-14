import { examRoutes } from "./exams";
import { Hono } from "hono";
import type { Bindings } from "../types/bindings";
import { authRoutes } from "./auth";
import { captchaRoutes } from "./captcha";
import { managementRoutes } from "./management";
import { classRoutes, classStudentRoutes } from "./classes";
import { userRoutes } from "./people";
import { menuRoutes, navigationRoutes } from "./menus";
import { profileRoutes } from "./profile";
import { teachingRoutes } from "./teaching";

export const apiRoutes = new Hono<{ Bindings: Bindings }>();

apiRoutes.get("/health", (c) => c.json({ ok: true }));
apiRoutes.route("/captcha", captchaRoutes);
apiRoutes.route("/auth", authRoutes);
apiRoutes.route("/profile", profileRoutes);
apiRoutes.route("/exams", examRoutes);
apiRoutes.route("/teaching", teachingRoutes);
apiRoutes.route("/users", userRoutes);
apiRoutes.route("/classes", classRoutes);
apiRoutes.route("/class-students", classStudentRoutes);
apiRoutes.route("/menus", menuRoutes);
apiRoutes.route("/navigation", navigationRoutes);
apiRoutes.route("/", managementRoutes);
