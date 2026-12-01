import { useState, useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { ClassOffering } from '../../../types/classOffering';
import { Modal, FormErrorBanner } from '../../ui/Modal';
import { Button } from '../../ui/Button';
import { useFormSubmit } from '../../../hooks/useFormSubmit';

interface CancelClassModalProps {
  isOpen: boolean;
  classOffering: ClassOffering | null;
  onClose: () => void;
  onSubmit: (id: string, reason: string) => Promise<void>;
}

export function CancelClassModal({
  isOpen,
  classOffering,
  onClose,
  onSubmit,
}: CancelClassModalProps) {
  const [reason, setReason] = useState('');
  const { isSubmitting, error, setError, reset: resetSubmit, submit } = useFormSubmit();

  useEffect(() => {
    if (!isOpen) {
      setReason('');
      resetSubmit();
    }
  }, [isOpen, resetSubmit]);

  const handleClose = () => {
    setReason('');
    resetSubmit();
    onClose();
  };

  if (!isOpen || !classOffering) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setError('Bắt buộc phải nhập lý do hủy lớp học phần.');
      return;
    }

    const outcome = await submit(
      () => onSubmit(classOffering.id, reason.trim()),
      'Lỗi khi hủy lớp'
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
      bodyClassName="p-0"
      icon={
        <div className="p-2 bg-rose-50 text-rose-600 rounded-lg">
          <AlertTriangle className="h-5 w-5" />
        </div>
      }
      title={<h2 className="text-base font-bold text-slate-900">Hủy lớp học phần</h2>}
      description={`Mã lớp: ${classOffering.classCode}`}
    >
      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        <FormErrorBanner error={error} />

        <div className="text-xs text-slate-600 leading-relaxed bg-amber-50/70 p-3 rounded-lg border border-amber-200/60">
          <p className="font-semibold text-amber-800">Lưu ý quan trọng:</p>
          <p className="mt-0.5">
            Lớp học sẽ chuyển sang trạng thái <strong>Đã hủy</strong>. Sinh viên đã đăng ký sẽ nhận được thông báo hủy lớp. Thao tác này không thể hoàn tác.
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
            Lý do hủy lớp <span className="text-rose-500">*</span>
          </label>
          <textarea
            required
            rows={3}
            placeholder="Nhập lý do cụ thể (VD: Giảng viên bận đột xuất, không đủ sĩ số tối thiểu,...)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full rounded-lg border border-slate-300 p-2.5 text-sm focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
          />
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
          <Button type="button" variant="outline" size="sm" onClick={handleClose} disabled={isSubmitting}>
            Quay lại
          </Button>
          <Button type="submit" variant="danger" size="sm" isLoading={isSubmitting}>
            {isSubmitting ? 'Đang xử lý...' : 'Xác nhận hủy lớp'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
