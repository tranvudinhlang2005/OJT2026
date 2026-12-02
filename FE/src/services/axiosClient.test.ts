import { describe, it, expect } from 'vitest';
import { AxiosError, AxiosHeaders } from 'axios';
import { getApiErrorDetails } from './axiosClient';

describe('getApiErrorDetails', () => {
  it('returns fallback instead of raw Axios network error message when response body is missing', () => {
    const axiosErr = new AxiosError(
      'Request failed with status code 502',
      'ERR_BAD_RESPONSE',
      { headers: new AxiosHeaders() }
    );

    const details = getApiErrorDetails(axiosErr, 'Lỗi hệ thống an toàn');
    expect(details.message).toBe('Lỗi hệ thống an toàn');
    expect(details.fieldErrors).toEqual({});
  });

  it('extracts server message and fieldErrors from Axios error payload', () => {
    const axiosErr = new AxiosError(
      'Request failed with status code 400',
      'ERR_BAD_REQUEST',
      { headers: new AxiosHeaders() },
      undefined,
      {
        status: 400,
        statusText: 'Bad Request',
        headers: new AxiosHeaders(),
        config: { headers: new AxiosHeaders() },
        data: {
          message: 'Dữ liệu không hợp lệ',
          details: { email: 'Email đã tồn tại' },
        },
      }
    );

    const details = getApiErrorDetails(axiosErr, 'Fallback');
    expect(details.message).toBe('Dữ liệu không hợp lệ');
    expect(details.fieldErrors).toEqual({ email: 'Email đã tồn tại' });
  });
});
