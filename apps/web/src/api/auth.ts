import { ApiError, apiClient } from "./client";
import { clearToken, getToken, setToken } from "./token";

export type User = {
  id: string;
  username: string;
  role: "admin" | "teacher" | "student";
};

export type LoginInput = {
  username: string;
  password: string;
  captchaId: string;
  captcha: string;
};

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
