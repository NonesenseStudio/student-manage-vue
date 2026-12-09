import type { Router } from "vue-router";
import { useAuthStore } from "@/stores/auth";
import { useNavigationStore } from "@/stores/navigation";
import { menuPages } from "./menuPages";
import { ApiError } from "@/api/client";
import type { Menu } from "../../../../shared/menu";

export function setupRouterGuards(router: Router) {
  const registered = new Map<
    string,
    { signature: string; remove: () => void }
  >();

  function syncRoutes(menus: Menu[]) {
    const active = new Set<string>();
    for (const menu of menus) {
      const { id, name, path, component, layout, title } = menu;
      if (!path || !component || !name || !layout) continue;
      const load = menuPages.get(component);
      if (!load) continue;
      active.add(id);
      const signature = JSON.stringify([name, path, component, layout, title]);
      const previous = registered.get(id);
      if (previous?.signature === signature) continue;
      previous?.remove();
      registered.set(id, {
        signature,
        remove: router.addRoute({
          path,
          name: "menu:" + name,
          component: load,
          meta: { layout, requiresAuth: true, menuId: id, title },
        }),
      });
    }
    for (const [id, route] of registered) {
      if (!active.has(id)) {
        route.remove();
        registered.delete(id);
      }
    }
  }

  router.beforeEach(async (to) => {
    if (["forbidden", "not-found", "server-error"].includes(String(to.name)))
      return;
    const auth = useAuthStore();
    const navigation = useNavigationStore();

    try {
      await auth.refreshSession();
      if (!auth.user || auth.user.mustChangePassword) {
        navigation.clear();
        syncRoutes([]);
        if (!auth.user)
          return to.name === "login"
            ? undefined
            : { name: "login", query: { redirect: to.fullPath } };
        return to.name === "change-password"
          ? undefined
          : { name: "change-password" };
      }
      if (to.name === "login" || to.name === "change-password")
        return { name: "home" };

      await navigation.refresh();
      syncRoutes(navigation.data.menus);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401)
        return {
          name: "login",
          query: { redirect: to.fullPath },
          replace: true,
        };
      if (error instanceof ApiError && error.status === 403)
        return { name: "change-password", replace: true };
      return {
        name: "server-error",
        query: { retry: to.fullPath },
        replace: true,
      };
    }

    const path = to.path.toLowerCase().replace(/\/$/, "");
    if (navigation.data.deniedPaths.includes(path))
      return { name: "forbidden" };
    if (to.meta.roles && !to.meta.roles.includes(auth.user.role))
      return { name: "forbidden" };
    const resolved = router.resolve(to.fullPath);
    if (resolved.name === "unmatched")
      return { name: "not-found", replace: true };
    if (resolved.matched.at(-1) !== to.matched.at(-1))
      return { path: to.path, query: to.query, hash: to.hash, replace: true };
  });
}
