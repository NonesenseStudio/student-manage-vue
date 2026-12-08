import { Hono } from "hono";
import { apiRoutes } from "./routes";
import type { Bindings } from "./types/bindings";

const app = new Hono<{ Bindings: Bindings }>();
app.route("/api", apiRoutes);
app.notFound((c) => c.json({ error: "Not found" }, 404));
export default app;
