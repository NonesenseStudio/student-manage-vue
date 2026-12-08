import type { CrudRecord, FormItemConfig } from "./types";

export function cloneValue<T>(value: T): T {
  if (Array.isArray(value)) return value.map(cloneValue) as T;
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, cloneValue(item)]),
    ) as T;
  return value;
}

export function getValue(data: CrudRecord, path: string): any {
  return path.split(".").reduce((current, key) => current?.[key], data as any);
}

export function setValue(data: CrudRecord, path: string, value: any) {
  const keys = path.split(".");
  const last = keys.pop();
  if (
    !last ||
    keys.some((key) =>
      ["__proto__", "constructor", "prototype"].includes(key),
    ) ||
    ["__proto__", "constructor", "prototype"].includes(last)
  )
    return;
  let current = data;
  for (const key of keys) {
    if (
      !current[key] ||
      typeof current[key] !== "object" ||
      Array.isArray(current[key])
    )
      current[key] = {};
    current = current[key];
  }
  current[last] = value;
}

export function isVisible(
  item: FormItemConfig,
  data: CrudRecord,
  isEdit: boolean,
) {
  return typeof item.visible === "function"
    ? item.visible(data, { isEdit })
    : item.visible !== false;
}
