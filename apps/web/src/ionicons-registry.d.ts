declare module "virtual:ionicons-registry" {
  import type { Component } from "vue";

  export const names: string[];
  export const groups: Record<string, () => Promise<Record<string, Component>>>;
}
