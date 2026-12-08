import { createRouter, createWebHistory } from "vue-router";
import type { User } from "@/api/auth";
import HomeView from "@/views/HomeView.vue";
import LoginView from "@/views/Login/login.vue";
import ErrorView from "@/views/ErrorView.vue";
import { setupRouterGuards } from "./guards";
declare module "vue-router" {
  interface RouteMeta {
    layout?: "main" | "blank";
    requiresAuth?: boolean;
    roles?: User["role"][];
  }
}
const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: "/",
      name: "home",
      component: HomeView,
      meta: { layout: "main", requiresAuth: true },
    },
    {
      path: "/login",
      name: "login",
      component: LoginView,
      meta: { layout: "blank" },
    },
    {
      path: "/users",
      name: "users",
      component: () => import("@/views/System/User/user.vue"),
      meta: { layout: "main", roles: ["admin"] },
    },
    {
      path: "/roles",
      name: "roles",
      component: () => import("@/views/System/Role/role.vue"),
      meta: { layout: "main", roles: ["admin"] },
    },
    {
      path: "/403",
      name: "forbidden",
      component: ErrorView,
      props: { code: 403 },
      meta: { layout: "blank" },
    },
    {
      path: "/404",
      name: "not-found",
      component: ErrorView,
      props: { code: 404 },
      meta: { layout: "blank" },
    },
    {
      path: "/500",
      name: "server-error",
      component: ErrorView,
      props: { code: 500 },
      meta: { layout: "blank" },
    },
    {
      path: "/:pathMatch(.*)*",
      name: "unmatched",
      component: ErrorView,
      props: { code: 404 },
      meta: { layout: "blank" },
    },
  ],
});

setupRouterGuards(router);

export default router;
