import type { Router } from "vue-router";
import { useAuthStore } from "@/stores/auth";

export function setupRouterGuards(router: Router) {
  router.beforeEach(async (to) => {
    if (to.name === "unmatched") return { name: "not-found", replace: true };
    if (["forbidden", "not-found", "server-error"].includes(String(to.name)))
      return;

    const auth = useAuthStore();
    try {
      await auth.refreshSession();
    } catch {
      return {
        name: "server-error",
        query: { retry: to.fullPath },
        replace: true,
      };
    }

    if ((to.meta.requiresAuth || to.meta.roles) && !auth.user)
      return { name: "login" };
    if (to.meta.roles && auth.user && !to.meta.roles.includes(auth.user.role)) {
      return { name: "forbidden" };
    }
    if (to.name === "login" && auth.user) return { name: "home" };
  });
}
