export const menuLayouts = ["main", "blank"] as const;

export type MenuLayout = (typeof menuLayouts)[number];
export type MenuIcon = string;

const recoveryMenus = [
  "manage-menus",
  "btn-menu-add",
  "btn-menu-edit",
  "btn-menu-remove",
];

export function isFixedMenu(id: string) {
  return recoveryMenus.includes(id);
}

export function menuPermission(component: string): Permission | null {
  if (
    !/^\/(System|Teacher)\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.vue$/.test(
      component,
    )
  )
    return null;
  return pagePermission(component) ?? "system:menu:list";
}

export type Menu = {
  id: string;
  parentId: string | null;
  type: "group" | "page" | "button";
  title: string;
  name: string | null;
  path: string | null;
  component: string | null;
  layout: MenuLayout | null;
  icon: MenuIcon | null;
  sort: number;
  enabled: number;
  hidden: number;
  permission: Permission | null;
};

export type MenuTree = Menu & { children?: MenuTree[] };

export type Navigation = {
  menus: Menu[];
  tree: MenuTree[];
  deniedPaths: string[];
};
import { pagePermission, type Permission } from "./permissions";
