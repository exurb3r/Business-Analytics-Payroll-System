import { describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  ForbiddenError,
  createApiClient,
} from '../src/lib/apiClient.js';

function fakeHttp() {
  return { request: vi.fn() };
}

describe('api client', () => {
  it('unwraps data and list metadata', async () => {
    const http = fakeHttp();
    http.request
      .mockResolvedValueOnce({ data: { success: true, data: { id: 'u1' } } })
      .mockResolvedValueOnce({
        data: { success: true, data: [{ id: 'e1' }], meta: { total: 1 } },
      });

    const api = createApiClient(http);

    await expect(api.get('/users/me')).resolves.toEqual({ id: 'u1' });
    await expect(api.getList('/employees')).resolves.toEqual({
      items: [{ id: 'e1' }],
      meta: { total: 1 },
    });
  });

  it('maps 403 responses to ForbiddenError', async () => {
    const http = fakeHttp();
    http.request.mockRejectedValueOnce({
      response: {
        status: 403,
        data: { error: { code: 'FORBIDDEN', message: 'Not allowed' } },
      },
      config: {},
    });

    const api = createApiClient(http);

    await expect(api.get('/admin/users')).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('refreshes once and retries the original request', async () => {
    const http = fakeHttp();
    http.request
      .mockRejectedValueOnce({
        response: {
          status: 401,
          data: { error: { code: 'TOKEN_EXPIRED', message: 'Expired' } },
        },
        config: { method: 'get', url: '/payslips/me' },
      })
      .mockResolvedValueOnce({ data: { success: true, data: { ok: true } } });

    const refresh = vi.fn().mockResolvedValue({});
    const onSessionExpired = vi.fn();
    const api = createApiClient(http, { refresh, onSessionExpired });

    await expect(api.get('/payslips/me')).resolves.toEqual({ ok: true });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(http.request).toHaveBeenCalledTimes(2);
    expect(onSessionExpired).not.toHaveBeenCalled();
  });

  it('emits session expired when refresh fails', async () => {
    const http = fakeHttp();
    http.request.mockRejectedValueOnce({
      response: {
        status: 401,
        data: { error: { code: 'TOKEN_EXPIRED', message: 'Expired' } },
      },
      config: {},
    });

    const refresh = vi.fn().mockRejectedValue(new Error('refresh failed'));
    const onSessionExpired = vi.fn();
    const api = createApiClient(http, { refresh, onSessionExpired });

    await expect(api.get('/payslips/me')).rejects.toBeInstanceOf(ApiError);
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
  });
});
