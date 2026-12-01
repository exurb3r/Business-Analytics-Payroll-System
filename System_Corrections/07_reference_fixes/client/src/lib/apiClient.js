import axios from 'axios';

const BASE_URL = import.meta.env.VITE_API_BASE_URL;
if (!BASE_URL) {
  throw new Error('VITE_API_BASE_URL is required (for example http://localhost:3500/api)');
}

export class ApiError extends Error {
  constructor(code, message, details, status) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.details = details;
    this.status = status;
  }
}

export class ForbiddenError extends ApiError {
  constructor(code, message, details, status) {
    super(code, message, details, status);
    this.name = 'ForbiddenError';
  }
}

let unauthorizedHandler = () => {};
export function onUnauthorized(handler) {
  unauthorizedHandler = handler;
  return () => {
    unauthorizedHandler = () => {};
  };
}

function toApiError(error) {
  if (!error.response) {
    return new ApiError('NETWORK_ERROR', 'Cannot reach the server', undefined, 0);
  }

  const { status, data } = error.response;
  const payload = data?.error || {};
  const ErrorClass = status === 403 ? ForbiddenError : ApiError;

  return new ErrorClass(
    payload.code || `HTTP_${status}`,
    payload.message || 'Request failed',
    payload.details,
    status
  );
}

const client = axios.create({
  baseURL: BASE_URL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

client.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;
    const isRefreshCall = String(original?.url || '').includes('/auth/refresh');

    if (status === 401 && original && !original._retry && !isRefreshCall) {
      original._retry = true;
      try {
        await client.post('/auth/refresh');
        return client(original);
      } catch {
        unauthorizedHandler();
        return Promise.reject(toApiError(error));
      }
    }

    return Promise.reject(toApiError(error));
  }
);

async function request(config) {
  const response = await client.request(config);
  return response.data?.data;
}

export const api = {
  get: (url, config) => request({ ...config, method: 'GET', url }),
  post: (url, body, config) => request({ ...config, method: 'POST', url, data: body }),
  put: (url, body, config) => request({ ...config, method: 'PUT', url, data: body }),
  patch: (url, body, config) => request({ ...config, method: 'PATCH', url, data: body }),
  del: (url, config) => request({ ...config, method: 'DELETE', url }),
};

// Lists need the pagination meta. Use this instead of api.get for collections.
export async function getPage(url, config) {
  const response = await client.request({ ...config, method: 'GET', url });
  return {
    data: response.data?.data ?? [],
    meta: response.data?.meta ?? null,
  };
}

export { client };
