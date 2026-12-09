import { defineAsyncComponent, type Component } from "vue";
import { groups, names } from "virtual:ionicons-registry";

const legacyIcons: Record<string, string> = {
  folder: "FolderOutline",
  school: "SchoolOutline",
  people: "PeopleOutline",
  person: "PersonOutline",
  book: "BookOutline",
  shield: "ShieldCheckmarkOutline",
  list: "ListOutline",
  settings: "SettingsOutline",
};

export const iconNames = [...names].sort();
const knownIcons = new Set(iconNames);

const components = new Map<string, Component>();
export function menuIcon(name: string): Component | undefined {
  const iconName = legacyIcons[name] ?? name;
  if (!/^[A-Z][A-Za-z0-9]{0,79}$/.test(iconName)) return undefined;
  if (!knownIcons.has(iconName)) return undefined;
  if (!components.has(iconName)) {
    components.set(
      iconName,
      defineAsyncComponent(async () => {
        const icons = await groups[iconName[0]!]!();
        return icons[iconName]!;
      }),
    );
  }
  return components.get(iconName);
}
