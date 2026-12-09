import type { Component } from "vue";
import { menuPermission } from "../../../../shared/menu";

const views = import.meta.glob<Component>(
  ["../views/System/**/*.vue", "../views/Teacher/**/*.vue"],
  { import: "default" },
);

export const menuPages = new Map(
  Object.entries(views).map(([path, load]) => [
    path.slice("../views".length),
    load,
  ]),
);

export const componentOptions = [...menuPages.keys()]
  .filter((path) => menuPermission(path))
  .sort()
  .map((path) => ({ label: path, value: path }));
