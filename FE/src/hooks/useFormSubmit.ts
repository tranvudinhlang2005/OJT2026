import { useCallback, useRef, useState } from 'react';
import { getApiErrorDetails, getApiErrorMessage } from '@/services/axiosClient';

export interface SubmitOutcome<T> {
  ok: boolean;
  value?: T;
  error?: string;
  fieldErrors?: Record<string, string>;
}

export async function runGuardedSubmit<T>(
  lockRef: { current: boolean },
  action: () => Promise<T>,
  handlers: {
    fallbackMessage: string;
    onStart: () => void;
    onError: (message: string, fieldErrors: Record<string, string>) => void;
    onFinish: () => void;
  }
): Promise<SubmitOutcome<T>> {
  if (lockRef.current) {
    return { ok: false };
  }

  lockRef.current = true;
  handlers.onStart();

  try {
    const value = await action();
    return { ok: true, value };
  } catch (err: unknown) {
    const details = getApiErrorDetails(err, handlers.fallbackMessage);
    const message = getApiErrorMessage(err, handlers.fallbackMessage);
    handlers.onError(message, details.fieldErrors);
    return { ok: false, error: details.message, fieldErrors: details.fieldErrors };
  } finally {
    lockRef.current = false;
    handlers.onFinish();
  }
}

export function removeFieldError(
  prev: Record<string, string>,
  field: string
): Record<string, string> {
  if (!(field in prev)) {
    return prev;
  }
  const next = { ...prev };
  delete next[field];
  return next;
}

export function useFormSubmit() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const submittingRef = useRef(false);

  const clearFieldError = useCallback((field: string) => {
    setFieldErrors((prev) => removeFieldError(prev, field));
  }, []);

  const reset = useCallback(() => {
    submittingRef.current = false;
    setIsSubmitting(false);
    setError(null);
    setFieldErrors({});
  }, []);

  const submit = useCallback(
    async <T,>(action: () => Promise<T>, fallbackMessage = 'Đã có lỗi xảy ra. Vui lòng thử lại.') => {
      return runGuardedSubmit(submittingRef, action, {
        fallbackMessage,
        onStart: () => {
          setIsSubmitting(true);
          setError(null);
          setFieldErrors({});
        },
        onError: (message, fields) => {
          setError(message);
          setFieldErrors(fields);
        },
        onFinish: () => {
          setIsSubmitting(false);
        },
      });
    },
    []
  );

  return {
    isSubmitting,
    error,
    fieldErrors,
    setError,
    setFieldErrors,
    clearFieldError,
    reset,
    submit,
  };
}
