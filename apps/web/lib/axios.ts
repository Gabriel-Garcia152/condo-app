import axios from "axios";

export const api = axios.create({
  baseURL: "/api",
  withCredentials: true,
});

let isRedirectingToLogin = false;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status !== 401 || typeof window === "undefined") {
      return Promise.reject(error);
    }

    const { pathname } = window.location;
    const isAuthPage =
      pathname.startsWith("/login") || pathname.startsWith("/register");

    if (isAuthPage) {
      return Promise.reject(error);
    }

    try {
      await api.post("/auth/logout");
    } catch {
      // logout não exige sessão válida; falha não deve impedir o redirect
    }

    if (!isRedirectingToLogin) {
      isRedirectingToLogin = true;
      window.location.href = "/login";
    }

    return Promise.reject(error);
  }
);
