import axios, { isAxiosError, isCancel, type AxiosError } from "axios";
import { clearToken, getToken } from "./token";

declare module "axios" {
  interface AxiosRequestConfig {
    silent?: boolean;
    skipSessionRedirect?: boolean;
  }
}

type ErrorBody = { error?: unknown };
type ErrorHandlers = {
  notify: (message: string) => void;
  onUnauthorized: () => boolean;
};

const errorMessages: Partial<Record<number, string>> = {
  400: "请求参数有误，请检查后重试。",
  401: "请检查登录信息后重试。",
  403: "没有权限执行此操作。",
  404: "请求的资源不存在。",
  408: "请求超时，请稍后重试。",
  409: "数据状态已变化，请刷新后重试。",
  413: "提交的数据过大，请缩减后重试。",
  422: "提交的数据有误，请检查后重试。",
  429: "操作过于频繁，请稍后重试。",
  500: "服务器处理失败，请稍后重试。",
  502: "服务暂不可用，请稍后重试。",
  503: "服务暂不可用，请稍后重试。",
  504: "服务响应超时，请稍后重试。",
};

export class ApiError extends Error {
  readonly status: number | undefined;

  constructor(message: string, status: number | undefined, cause: AxiosError) {
    super(message, { cause });
    this.name = "ApiError";
    this.status = status;
  }
}

let errorHandlers: ErrorHandlers | undefined;

export function setApiErrorHandlers(handlers: ErrorHandlers) {
  errorHandlers = handlers;
  return () => {
    if (errorHandlers === handlers) errorHandlers = undefined;
  };
}

export const apiClient = axios.create({
  baseURL: "/api",
  timeout: 10_000,
  headers: { Accept: "application/json" },
});

apiClient.interceptors.request.use((config) => {
  const token = getToken();
  if (token && typeof window !== "undefined") {
    const destination = new URL(apiClient.getUri(config), window.location.href);
    if (
      destination.origin === window.location.origin &&
      config.url !== "/captcha"
    ) {
      config.headers.set("Authorization", `Bearer ${token}`, false);
    }
  }
  if (
    config.method === "get" &&
    (config.url === "/auth/me" || config.url === "/captcha")
  ) {
    config.headers.set("Cache-Control", "no-cache", false);
  }
  return config;
});

function getErrorMessage(error: AxiosError<ErrorBody>) {
  if (!error.response) {
    if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
      return "请求超时，请稍后重试。";
    }
    if (error.code === "ERR_NETWORK" || error.request) {
      return "网络连接失败，请检查网络后重试。";
    }
    return "请求发送失败，请稍后重试。";
  }

  const { status, data } = error.response;
  if (
    status >= 400 &&
    status < 500 &&
    typeof data?.error === "string" &&
    data.error.trim()
  ) {
    return data.error.trim();
  }
  return errorMessages[status] ?? "请求失败，请稍后重试。";
}

apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (isCancel(error) || !isAxiosError<ErrorBody>(error)) throw error;

    const status = error.response?.status;
    const sentAuthorization = error.config?.headers?.get("Authorization");
    const currentAuthorization = getToken()
      ? `Bearer ${getToken()}`
      : undefined;
    const currentRequest = sentAuthorization === currentAuthorization;
    const expired =
      status === 401 && !error.config?.skipSessionRedirect && currentRequest;
    if (expired) clearToken();
    const message = expired
      ? "登录已失效，请重新登录。"
      : getErrorMessage(error);
    const shouldNotify = !expired || errorHandlers?.onUnauthorized() !== false;
    if (shouldNotify && !error.config?.silent) errorHandlers?.notify(message);

    throw new ApiError(message, status, error);
  },
);
