// src/lib/axios.ts
import axios from "axios";
import { useAuthStore } from "@/stores/authStore";

/** Must be absolute API host. Missing VITE_API_URL at build time posts to the SPA origin → 405. */
const LOCAL_API_BASE_URL = "http://localhost:4000";
const API_BASE_URL = (
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? LOCAL_API_BASE_URL : "https://api-pro.rydlearning.com")
).replace(/\/$/, "");

const axiosInstance = axios.create({
  baseURL: API_BASE_URL,
});

axiosInstance.defaults.withCredentials = true;

// Request Interceptor
axiosInstance.interceptors.request.use(
  (config) => {
    const token = useAuthStore.getState().accessToken;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    // Learner's timezone so the API counts streaks and the daily goal by their local day.
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (timezone) config.headers["X-Timezone"] = timezone;
    } catch {
      // Older browsers: the API falls back to the profile timezone, then UTC.
    }
    return config;
  },
  (error) => Promise.reject(error)
);

const TECHNICAL_ERROR = /failed to fetch|network error|networkerror|load failed|typeerror|syntaxerror|unexpected token|request failed with status code|econnrefused|enotfound|etimedout/i;

axiosInstance.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isAxiosError(error)) {
      const raw = error.message || "";
      const data = error.response?.data as { message?: string } | undefined;
      const apiMessage = typeof data?.message === "string" ? data.message.trim() : "";
      if (!error.response) {
        error.message = /timeout/i.test(raw)
          ? "This is taking too long. Check your connection and try again."
          : "Couldn't connect to RYD. Check your connection and try again.";
      } else if (apiMessage && !TECHNICAL_ERROR.test(apiMessage)) {
        error.message = apiMessage;
      } else if (TECHNICAL_ERROR.test(raw) || /^request failed with status code/i.test(raw)) {
        error.message = "Something went wrong. Please try again.";
      }
    }
    return Promise.reject(error);
  }
);

export default axiosInstance;
