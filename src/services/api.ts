import axios from "axios";

const renderApiOrigin = import.meta.env.VITE_API_ORIGIN?.replace(/\/+$/, "");
const defaultApiBase = renderApiOrigin ? `${renderApiOrigin}/api/v1` : "/api/v1";

// Access token kept strictly in JS memory (never localStorage or sessionStorage).
let inMemoryAccessToken: string | null = null;

export function setAccessToken(token: string | null) {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

const publicAuthEndpoints = new Set([
  "/auth/login/",
  "/auth/register/",
  "/auth/verify-email/",
  "/auth/password/reset/",
  "/auth/password/reset/confirm/",
  "/auth/token/refresh/",
]);

const isPublicAuthRequest = (url?: string) =>
  publicAuthEndpoints.has(url?.split("?")[0] ?? "");

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || defaultApiBase,
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  if (!isPublicAuthRequest(config.url) && inMemoryAccessToken) {
    config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config as typeof error.config & { _retry?: boolean };
    if (
      error.response?.status === 401 &&
      original &&
      !original._retry &&
      !isPublicAuthRequest(original.url)
    ) {
      original._retry = true;
      try {
        const { data } = await axios.post(
          `${api.defaults.baseURL}/auth/token/refresh/`,
          {},
          { withCredentials: true },
        );
        if (data?.access) {
          setAccessToken(data.access);
          original.headers.Authorization = `Bearer ${data.access}`;
          return api(original);
        }
      } catch {
        setAccessToken(null);
      }
    }
    return Promise.reject(error);
  },
);

export default api;
