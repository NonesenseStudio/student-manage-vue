import { apiClient } from "./client";
import type { User } from "./auth";

export type Role = {
  id: string;
  code: string;
  name: string;
  description: string;
  builtin: number;
};
export type Account = User & { disabled: number };
export type AccountDetail = Account & {
  roles: Pick<Role, "id" | "code" | "name">[];
};
export type Page<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
};
export type AccountInput = {
  username: string;
  password?: string;
  role?: User["role"];
  disabled: boolean;
  roleIds?: string[];
};
export type RoleInput = { code: string; name: string; description: string };

export async function getUsers(params: Record<string, unknown>) {
  return (await apiClient.post<Page<Account>>("/users/page", params)).data;
}
export async function getUser(id: string) {
  return (
    await apiClient.get<{ user: AccountDetail }>(
      `/users/${encodeURIComponent(id)}`,
    )
  ).data.user;
}
export const createUser = (input: AccountInput) =>
  apiClient.post("/users", input);
export const updateUser = (id: string, input: AccountInput) =>
  apiClient.put(`/users/${encodeURIComponent(id)}`, input);
export const deleteUser = (id: string) =>
  apiClient.delete(`/users/${encodeURIComponent(id)}`);

export async function getRoles(params: Record<string, unknown>) {
  return (await apiClient.post<Page<Role>>("/roles/page", params)).data;
}
export async function getRole(id: string) {
  return (
    await apiClient.get<{ role: Role }>(`/roles/${encodeURIComponent(id)}`)
  ).data.role;
}
export const createRole = (input: RoleInput) => apiClient.post("/roles", input);
export const updateRole = (id: string, input: RoleInput) =>
  apiClient.put(`/roles/${encodeURIComponent(id)}`, input);
export const deleteRole = (id: string) =>
  apiClient.delete(`/roles/${encodeURIComponent(id)}`);

export async function getAllRoles() {
  const items: Role[] = [];
  let page = 1;
  while (true) {
    const result = await getRoles({ page, pageSize: 100 });
    items.push(...result.items);
    if (items.length >= result.total || result.items.length === 0) return items;
    page++;
  }
}
