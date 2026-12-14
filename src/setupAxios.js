import axios from "axios";
import { isNativePos, nativeAdapter } from './pos/nativeBridge';
import { accessDestination, getCurrentSession, forgetSession } from './auth/webSession';

import { baseURL, localManagerProduction, productionApi } from "./apiBaseUrl";

const api = axios.create({
  ...(isNativePos ? { adapter: nativeAdapter } : {}),
  baseURL,
  headers: {
    "Content-Type": "application/json",
  },
});

if (!isNativePos) {
  api.interceptors.request.use(config => {
    const session = getCurrentSession();
    const useProduction = localManagerProduction && accessDestination().role === "global_admin";
    if (useProduction) config.baseURL = productionApi;
    const isOwnApi = new URL(config.url, config.baseURL).origin === new URL(useProduction ? productionApi : baseURL).origin;
    if (isOwnApi && session && !config.headers.Authorization) config.headers.Authorization = `Bearer ${session.sessionToken}`;
    return config;
  });
  api.interceptors.response.use(response => response, error => {
    const session = getCurrentSession();
    if (error.response?.status === 401 && session && error.config?.headers?.Authorization === `Bearer ${session.sessionToken}` &&
        !/login|password/.test(error.config?.url || '')) {
      forgetSession(session);
      window.dispatchEvent(new Event('volta-session-expired'));
    }
    return Promise.reject(error);
  });
}

export default api;
