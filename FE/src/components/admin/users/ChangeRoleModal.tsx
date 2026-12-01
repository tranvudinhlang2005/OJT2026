import React, { useEffect } from 'react';
import { AlertTriangle, ArrowUpCircle, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { ManagedUser, SystemRole } from '../../../types/user';
import { Modal, FormErrorBanner } from '../../ui/Modal';
import { Button } from '../../ui/Button';
import { useFormSubmit } from '../../../hooks/useFormSubmit';

interface ChangeRoleModalProps {
  isOpen: boolean;
  user: ManagedUser | null;
  onClose: () => void;
  onSubmit: (id: string, newRole: SystemRole) => Promise<void>;
}

export const ChangeRoleModal: React.FC<ChangeRoleModalProps> = ({
  isOpen,
  user,
  onClose,
  onSubmit,
}) => {
  const { isSubmitting, error, reset: resetSubmit, submit } = useFormSubmit();

  useEffect(() => {
    if (!isOpen) {
      resetSubmit();
    }
  }, [isOpen, resetSubmit]);

  const handleClose = () => {
    resetSubmit();
    onClose();
  };

  if (!isOpen || !user) return null;

  const currentRole = user.role;
  const isPromoting = currentRole === 'TRAINING_MANAGER';
  const targetRole: SystemRole = isPromoting ? 'TRAINING_ADMIN' : 'TRAINING_MANAGER';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const outcome = await submit(
      () => onSubmit(user.id, targetRole),
      'Có lỗi xảy ra khi đổi vai trò'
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
        isPromoting ? (
          <ShieldCheck className="h-5 w-5 text-indigo-600" />
        ) : (
          <ShieldAlert className="h-5 w-5 text-amber-600" />
        )
      }
      title={
        <span className="text-indigo-700 font-semibold text-base">
          {isPromoting
            ? 'Nâng quyền Quản lý đào tạo lên Admin'
            : 'Hạ vai trò Admin về Quản lý đào tạo'}
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        <FormErrorBanner error={error} />

        <div className="rounded-xl bg-slate-50 p-4 text-xs text-slate-700 space-y-2 border border-slate-200">
          <p className="font-semibold text-slate-800">Tài khoản được phân quyền:</p>
          <div className="grid grid-cols-2 gap-2 text-slate-700">
            <div>
              <span className="text-slate-500">Họ tên:</span> {user.fullName}
            </div>
            <div>
              <span className="text-slate-500">Username:</span> @{user.username}
            </div>
          </div>
        </div>

        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm">
            <span className="text-slate-500">Vai trò hiện tại:</span>
            <span className="font-bold text-slate-800">
              {currentRole === 'TRAINING_ADMIN' ? 'Admin Đào tạo' : 'Quản lý Đào tạo'}
            </span>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-indigo-200 bg-indigo-50/60 p-3 text-sm">
            <span className="text-indigo-800 font-medium">Vai trò mới sau khi chuyển:</span>
            <span className="font-bold text-indigo-700 flex items-center gap-1.5">
              {isPromoting && <ArrowUpCircle className="h-4 w-4" />}
              {targetRole === 'TRAINING_ADMIN'
                ? 'Admin Đào tạo (Training Admin)'
                : 'Quản lý Đào tạo (Training Manager)'}
            </span>
          </div>
        </div>

        {isPromoting ? (
          <div className="rounded-lg bg-indigo-50/70 p-3 text-xs text-indigo-900 border border-indigo-200/80 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-indigo-800">
              <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
              <span>Quy định phân quyền Admin:</span>
            </div>
            <p>
              • Hệ thống không cho phép tạo mới trực tiếp Admin. Việc ủy quyền Admin chỉ được thực hiện thông qua nâng quyền từ Quản lý đào tạo.
            </p>
            <p>
              • Sau khi nâng quyền, tài khoản này sẽ có toàn quyền quản trị hệ thống, quản lý tài khoản và phân quyền cho người dùng khác.
            </p>
          </div>
        ) : (
          <div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800 border border-amber-200 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
              <span>Lưu ý bảo mật:</span>
            </div>
            <p>• Hệ thống luôn yêu cầu phải có ít nhất một tài khoản Admin đang hoạt động.</p>
            <p>
              • Sau khi hạ quyền, phiên đăng nhập của người dùng sẽ bị thu hồi và họ sẽ chỉ có quyền hạn của Quản lý đào tạo.
            </p>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-3">
          <Button type="button" variant="outline" onClick={handleClose} disabled={isSubmitting}>
            Hủy
          </Button>
          <Button type="submit" variant={isPromoting ? 'primary' : 'warning'} isLoading={isSubmitting}>
            {isSubmitting
              ? 'Đang xử lý...'
              : isPromoting
                ? 'Xác nhận nâng lên Admin'
                : 'Xác nhận hạ quyền'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
