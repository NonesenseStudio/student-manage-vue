export type Permission = `${string}:${string}:${string}`;

export function isPermission(value: unknown): value is Permission {
  return (
    typeof value === "string" &&
    value.length <= 100 &&
    /^[a-z][a-zA-Z0-9_-]*:[a-z][a-zA-Z0-9_-]*:[a-z][a-zA-Z0-9_-]*$/.test(value)
  );
}

export function isSystemPermission(permission: Permission) {
  return permission.startsWith("system:");
}

const pagePermissions: Record<string, Permission> = {
  "/System/School/Assignments.vue": "school:assignment:list",
  "/System/School/Timetable.vue": "school:timetable:list",
  "/System/School/Exams.vue": "school:exam:list",
  "/System/School/Scores.vue": "school:score:list",
  "/System/School/Audit.vue": "school:audit:list",
  "/System/User/Users.vue": "system:user:list",
  "/System/School/Classes.vue": "system:class:list",
  "/System/School/Teaching.vue": "school:teaching:list",
  "/System/Menu/Menus.vue": "system:menu:list",
  "/System/Role/role.vue": "system:role:list",
  "/Teacher/ClassStudents.vue": "school:classStudent:list",
};

export function pagePermission(component: string): Permission | null {
  return pagePermissions[component] ?? null;
}
