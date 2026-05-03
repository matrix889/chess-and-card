export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://localhost:4100";

export const SOCKET_URL = (import.meta.env.VITE_SOCKET_URL as string | undefined) ?? API_BASE_URL;

