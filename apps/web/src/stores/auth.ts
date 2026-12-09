import { acceptHMRUpdate, defineStore } from "pinia";
import { shallowRef } from "vue";
import * as authApi from "@/api/auth";
import type { LoginInput, User } from "@/api/auth";
import type { Permission } from "../../../../shared/permissions";

export const useAuthStore = defineStore("auth", () => {
  const user = shallowRef<User | null>(null);

  async function refreshSession() {
    user.value = await authApi.getCurrentUser();
  }

  async function login(input: LoginInput) {
    user.value = await authApi.login(input);
  }

  async function logout() {
    await authApi.logout();
    user.value = null;
  }

  function hasPermission(permission: Permission) {
    return user.value?.permissions?.includes(permission) ?? false;
  }

  return { user, refreshSession, login, logout, hasPermission };
});

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useAuthStore, import.meta.hot));
}
