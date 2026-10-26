import axios, { type InternalAxiosRequestConfig } from "axios";

interface RetryableConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

export const api = axios.create({
  baseURL: "/api",
  withCredentials: true,
});

const refreshApi = axios.create({
  baseURL: "/api",
  withCredentials: true,
});

let refreshPromise: Promise<boolean> | null = null;
let isRedirectingToLogin = false;

const AUTH_ROUTES = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
];
const PUBLIC_ROUTES = ["/", "/auth/callback"];

function isPublicRoute(pathname: string): boolean {
  if (PUBLIC_ROUTES.includes(pathname)) return true;
  return AUTH_ROUTES.some((route) => pathname.startsWith(route));
}

async function tryRefresh(): Promise<boolean> {
  await refreshApi.post("/auth/refresh");
  return true;
}

function refreshSession(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = tryRefresh()
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

function redirectOnce() {
  if (!isRedirectingToLogin && typeof window !== "undefined") {
    isRedirectingToLogin = true;
    window.location.replace("/login");
  }
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status !== 401 || typeof window === "undefined") {
      return Promise.reject(error);
    }

    const { pathname } = window.location;

    if (isPublicRoute(pathname)) {
      return Promise.reject(error);
    }

    const config = error.config as RetryableConfig | undefined;

    if (config?._retry) {
      redirectOnce();
      return Promise.reject(error);
    }
    if (config) config._retry = true;

    const refreshed = await refreshSession();

    if (!refreshed) {
      try {
        await refreshApi.post("/auth/logout");
      } catch {
        // best-effort cookie cleanup
      }
      redirectOnce();
      return Promise.reject(error);
    }

    return api(config!);
  },
);
