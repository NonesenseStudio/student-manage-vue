import { apiClient } from "./client";

export type Role = {
  id: string;
  code: string;
  name: string;
  description: string;
  builtin: number;
};
export type Page<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
};
export type RoleInput = {
  code: string;
  name: string;
  description: string;
  menuIds?: string[];
};

export async function getRoles(params: Record<string, unknown>) {
  return (await apiClient.post<Page<Role>>("/roles/page", params)).data;
}
export async function getRole(id: string) {
  return (
    await apiClient.get<{
      role: Role & { menuIds: string[]; version: number };
    }>(`/roles/${encodeURIComponent(id)}`)
  ).data.role;
}
export const createRole = (input: RoleInput) => apiClient.post("/roles", input);
export const updateRole = (
  id: string,
  input: RoleInput & { version: number },
) => apiClient.put(`/roles/${encodeURIComponent(id)}`, input);
export const deleteRole = (id: string) =>
  apiClient.delete(`/roles/${encodeURIComponent(id)}`);
