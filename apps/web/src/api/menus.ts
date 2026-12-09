import type { Menu, MenuTree, Navigation } from "../../../../shared/menu";
import { apiClient } from "./client";

export type MenuInput = Omit<Menu, "id" | "enabled" | "hidden"> & {
  enabled: boolean;
  hidden: boolean;
};

export async function getNavigation() {
  return (
    await apiClient.get<Navigation>("/navigation", {
      silent: true,
      skipSessionRedirect: true,
    })
  ).data;
}

export async function getMenuTree() {
  return (await apiClient.get<{ items: MenuTree[] }>("/menus/tree")).data.items;
}

export const createMenu = (input: MenuInput) => apiClient.post("/menus", input);

export const updateMenu = (id: string, input: MenuInput) =>
  apiClient.put("/menus/" + encodeURIComponent(id), input);

export const deleteMenu = (id: string) =>
  apiClient.delete("/menus/" + encodeURIComponent(id));
