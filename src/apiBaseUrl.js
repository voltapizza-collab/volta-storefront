export const productionApi = "https://api.voltapizza.com";

// Explicit opt-in for this local manager. Never take an API destination from the URL.
export const localManagerProduction =
  process.env.REACT_APP_LOCAL_MANAGER_PRODUCTION === "true" &&
  typeof window !== "undefined" && window.location.origin === "http://localhost:3000";

const getDefaultApiUrl = () => {
  if (typeof window === "undefined") return "http://localhost:8080";

  const { protocol, hostname } = window.location;
  const isLocalHost = ["localhost", "127.0.0.1", "::1"].includes(hostname);

  if (isLocalHost) return "http://localhost:8080";
  if (protocol === "https:") return productionApi;

  return `${protocol}//${hostname}:8080`;
};

export const baseURL =
  process.env.REACT_APP_API_URL?.trim() || getDefaultApiUrl();
