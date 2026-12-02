import React, { useState, useEffect } from 'react';
import { KeyRound, RefreshCw } from 'lucide-react';
import type { ManagedUser } from '../../../types/user';
import { generateTemporaryPassword } from '../../../services/userService';
import { validatePassword } from '../../../utils/validation';
import { formInputClassName } from '../../../utils/formStyles';
import { Modal, FormErrorBanner } from '../../ui/Modal';
import { Button } from '../../ui/Button';
import { useFormSubmit } from '../../../hooks/useFormSubmit';

interface ResetPasswordModalProps {
  isOpen: boolean;
  user: ManagedUser | null;
  onClose: () => void;
  onSubmit: (id: string, temporaryPassword?: string) => Promise<void>;
}

export const ResetPasswordModal: React.FC<ResetPasswordModalProps> = ({
  isOpen,
  user,
  onClose,
  onSubmit,
}) => {
  const [temporaryPassword, setTemporaryPassword] = useState('');
  const { isSubmitting, error, setError, reset: resetSubmit, submit } = useFormSubmit();

  useEffect(() => {
    if (!isOpen) {
      setTemporaryPassword('');
      resetSubmit();
    } else {
      setTemporaryPassword(generateTemporaryPassword());
    }
  }, [isOpen, resetSubmit]);

  const handleClose = () => {
    setTemporaryPassword('');
    resetSubmit();
    onClose();
  };

  if (!isOpen || !user) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const passwordError = validatePassword(temporaryPassword);
    if (passwordError) {
      setError(passwordError);
      return;
    }
    const outcome = await submit(
      () => onSubmit(user.id, temporaryPassword),
      'Có lỗi xảy ra khi đặt lại mật khẩu'
    );
    if (outcome.ok) {
      handleClose();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      disableClose={isSubmitting}
      maxWidth="md"
      headerClassName="border-b border-slate-200 px-6 py-4"
      bodyClassName="p-0"
      icon={
        <span className="text-amber-600">
          <KeyRound className="h-5 w-5" />
        </span>
      }
      title={
        <span className="text-amber-600 font-semibold text-base">Đặt lại mật khẩu người dùng</span>
      }
    >
      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        <FormErrorBanner error={error} />

        <p className="text-sm text-slate-600">
          Bạn có chắc chắn muốn đặt lại mật khẩu cho tài khoản{' '}
          <strong className="text-slate-900 font-mono">@{user.username}</strong> ({user.fullName})?
        </p>

        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="reset-new-password" className="font-semibold">
              Mật khẩu mới *
            </label>
            <button
              type="button"
              onClick={() => {
                setTemporaryPassword(generateTemporaryPassword());
                setError(null);
              }}
              disabled={isSubmitting}
              className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50"
            >
              <RefreshCw className="h-3 w-3" />
              Tạo ngẫu nhiên
            </button>
          </div>
          <input
            id="reset-new-password"
            type="text"
            value={temporaryPassword}
            onChange={(e) => {
              setTemporaryPassword(e.target.value);
              if (error) setError(null);
            }}
            disabled={isSubmitting}
            placeholder="Nhập mật khẩu mới (VD: Student@2026)"
            className={`${formInputClassName(false)} bg-white font-mono text-sm font-semibold tracking-wider`}
          />
          <p className="text-[11px] text-amber-700">
            * Người dùng nên đổi mật khẩu ngay sau lần đăng nhập đầu tiên để đảm bảo an toàn.
          </p>
        </div>

        <div className="flex items-center justify-end gap-3 pt-3">
          <Button type="button" variant="outline" onClick={handleClose} disabled={isSubmitting}>
            Hủy
          </Button>
          <Button type="submit" variant="warning" isLoading={isSubmitting}>
            {isSubmitting ? 'Đang thực hiện...' : 'Xác nhận đặt lại'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
