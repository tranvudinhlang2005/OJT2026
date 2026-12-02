import { describe, it, expect, vi } from 'vitest';
import { runGuardedSubmit, removeFieldError } from './useFormSubmit';
import { getApiErrorMessage } from '@/services/axiosClient';

describe('runGuardedSubmit', () => {
  it('runs action, notifies start and finish, and returns outcome value on success', async () => {
    const lockRef = { current: false };
    const onStart = vi.fn();
    const onError = vi.fn();
    const onFinish = vi.fn();

    const outcome = await runGuardedSubmit(lockRef, async () => 42, {
      fallbackMessage: 'Fallback',
      onStart,
      onError,
      onFinish,
    });

    expect(outcome).toEqual({ ok: true, value: 42 });
    expect(lockRef.current).toBe(false);
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('skips duplicate concurrent submissions while lock is active', async () => {
    const lockRef = { current: true };
    const action = vi.fn(async () => 'never');
    const onStart = vi.fn();
    const onError = vi.fn();
    const onFinish = vi.fn();

    const outcome = await runGuardedSubmit(lockRef, action, {
      fallbackMessage: 'Fallback',
      onStart,
      onError,
      onFinish,
    });

    expect(outcome).toEqual({ ok: false });
    expect(action).not.toHaveBeenCalled();
    expect(onStart).not.toHaveBeenCalled();
    expect(onFinish).not.toHaveBeenCalled();
  });

  it('captures server error message and fieldErrors on failure and releases lock', async () => {
    const lockRef = { current: false };
    const onStart = vi.fn();
    const onError = vi.fn();
    const onFinish = vi.fn();
    const axiosLikeError = {
      isAxiosError: true,
      response: {
        data: {
          message: 'Dữ liệu không hợp lệ',
          details: { code: 'Mã đã tồn tại' },
        },
      },
    };

    const outcome = await runGuardedSubmit(
      lockRef,
      async () => {
        throw axiosLikeError;
      },
      {
        fallbackMessage: 'Fallback',
        onStart,
        onError,
        onFinish,
      }
    );

    expect(outcome).toEqual({
      ok: false,
      error: 'Dữ liệu không hợp lệ',
      fieldErrors: { code: 'Mã đã tồn tại' },
    });
    expect(lockRef.current).toBe(false);
    expect(onError).toHaveBeenCalledWith('Dữ liệu không hợp lệ (code: Mã đã tồn tại)', {
      code: 'Mã đã tồn tại',
    });
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('extracts plain Error message when not an Axios error', () => {
    expect(getApiErrorMessage(new Error('Network down'), 'Fallback')).toBe('Network down');
    expect(getApiErrorMessage(null, 'Fallback')).toBe('Fallback');
  });
});

describe('removeFieldError', () => {
  it('returns the same reference when field is not present', () => {
    const errors = { email: 'Invalid' };
    expect(removeFieldError(errors, 'username')).toBe(errors);
  });

  it('removes only the specified field error', () => {
    const errors = { email: 'Invalid', username: 'Required' };
    expect(removeFieldError(errors, 'email')).toEqual({ username: 'Required' });
  });
});
