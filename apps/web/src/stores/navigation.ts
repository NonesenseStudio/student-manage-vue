import { shallowRef } from "vue";
import { defineStore } from "pinia";
import { getNavigation } from "@/api/menus";
import { getToken } from "@/api/token";
import type { Navigation } from "../../../../shared/menu";

export const useNavigationStore = defineStore("navigation", () => {
  const data = shallowRef<Navigation>({ menus: [], tree: [], deniedPaths: [] });
  let sequence = 0;

  async function refresh() {
    const token = getToken();
    const current = ++sequence;
    const result = await getNavigation();
    if (sequence === current && token && token === getToken())
      data.value = result;
  }

  function clear() {
    sequence++;
    data.value = { menus: [], tree: [], deniedPaths: [] };
  }
  return { data, refresh, clear };
});
