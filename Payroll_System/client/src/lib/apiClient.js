import axios from 'axios';
import { env } from '../config/env.js';
import { emitSessionExpired } from './authEvents.js';

export class ApiError extends Error {
  constructor(code, message, status = 0, details = []) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export class ForbiddenError extends ApiError {
  constructor(code, message, status = 403, details = []) {
    super(code, message, status, details);
    this.name = 'ForbiddenError';
  }
}

function toApiError(error) {
  if (!error?.response) {
    return new ApiError('NETWORK_ERROR', 'Unable to reach the server.', 0);
  }

  const { status, data } = error.response;
  const payload = data?.error ?? {};
  const ErrorType = status === 403 ? ForbiddenError : ApiError;

  return new ErrorType(
    payload.code || 'REQUEST_FAILED',
    payload.message || 'Request failed.',
    status,
    payload.details || []
  );
}

export function createApiClient(http, options = {}) {
  const refresh = options.refresh;
  const onSessionExpired = options.onSessionExpired ?? emitSessionExpired;
  let refreshPromise = null;

  function refreshOnce() {
    if (!refreshPromise) {
      refreshPromise = Promise.resolve()
        .then(() =>
          refresh
            ? refresh()
            : axios.post(`${env.apiBaseUrl}/auth/refresh`, null, { withCredentials: true })
        )
        .finally(() => {
          refreshPromise = null;
        });
    }
    return refreshPromise;
  }

  async function request(method, path, data, config = {}) {
    const requestConfig = { method, url: path, data, ...config };

    try {
      const response = await http.request(requestConfig);
      return response.data;
    } catch (error) {
      const apiError = toApiError(error);
      const original = error.config ?? requestConfig;
      const isAuthRequest = String(path).startsWith('/auth/');

      if (apiError.status === 401 && !isAuthRequest && !original._retried) {
        try {
          await refreshOnce();
          const retried = await http.request({ ...original, _retried: true });
          return retried.data;
        } catch {
          onSessionExpired();
          throw apiError;
        }
      }

      if (apiError.status === 401 && !isAuthRequest) {
        onSessionExpired();
      }

      throw apiError;
    }
  }

  const unwrap = (envelope) => envelope?.data;

  return {
    request,
    async get(path, config) {
      return unwrap(await request('get', path, undefined, config));
    },
    async getList(path, config) {
      const envelope = await request('get', path, undefined, config);
      return { items: envelope?.data ?? [], meta: envelope?.meta };
    },
    async post(path, body, config) {
      return unwrap(await request('post', path, body, config));
    },
    async patch(path, body, config) {
      return unwrap(await request('patch', path, body, config));
    },
    async delete(path, config) {
      return unwrap(await request('delete', path, undefined, config));
    },
  };
}

export const api = createApiClient(
  axios.create({
    baseURL: env.apiBaseUrl,
    withCredentials: true,
    timeout: 15000,
    headers: { 'Content-Type': 'application/json' },
  })
);
