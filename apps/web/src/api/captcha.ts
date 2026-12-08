import { apiClient } from "./client";

export type Captcha = {
  id: string;
  image: string;
  expiresAt: number;
};

export async function getCaptcha() {
  const { data } = await apiClient.get<Captcha>("/captcha", {
    silent: true,
    skipSessionRedirect: true,
  });
  return data;
}
