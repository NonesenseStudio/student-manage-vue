import { ApiError, apiClient } from "./client";
import { clearToken, getToken, setToken } from "./token";
import type { Permission } from "../../../../shared/permissions";

export type User = {
  id: string;
  username: string;
  role: "admin" | "teacher" | "student";
  mustChangePassword: number;
  permissions: Permission[];
};

export type LoginInput = {
  username: string;
  password: string;
  captchaId: string;
  captcha: string;
};

export type Profile = {
  username: string;
  role: User["role"];
  name: string | null;
  studentClass: string | null;
  teachingClasses: string[];
  headClass: string | null;
};

export async function getProfile() {
  return (await apiClient.get<{ profile: Profile }>("/profile")).data.profile;
}

export async function getCurrentUser() {
  const token = getToken();
  if (!token) return null;
  try {
    const { data } = await apiClient.get<{ user: User }>("/auth/me", {
      silent: true,
      skipSessionRedirect: true,
    });
    return data.user;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      clearToken(token);
      return null;
    }
    throw error;
  }
}

export async function login(input: LoginInput) {
  const { data } = await apiClient.post<{ user: User; token: string }>(
    "/auth/login",
    input,
    {
      skipSessionRedirect: true,
    },
  );
  setToken(data.token);
  return data.user;
}

export async function logout() {
  const token = getToken();
  await apiClient.post("/auth/logout", {});
  clearToken(token);
}

export async function changePassword(
  currentPassword: string,
  password: string,
) {
  const token = getToken();
  await apiClient.post("/auth/password", { currentPassword, password });
  clearToken(token);
}
