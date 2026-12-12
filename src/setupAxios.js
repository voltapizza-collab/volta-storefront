import axios from "axios";
import { isNativePos, nativeAdapter } from './pos/nativeBridge';
import { getCurrentSession, forgetSession } from './auth/webSession';

import { baseURL } from "./apiBaseUrl";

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
    const isOwnApi = new URL(config.url, config.baseURL).origin === new URL(baseURL).origin;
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
