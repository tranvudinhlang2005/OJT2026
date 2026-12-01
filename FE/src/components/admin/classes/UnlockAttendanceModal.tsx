import { useState, useEffect } from 'react';
import { Unlock } from 'lucide-react';
import type { ClassSession } from '../../../types/classOffering';
import { formatDate } from '../../../utils/dateFormat';
import { Modal, FormErrorBanner } from '../../ui/Modal';
import { Button } from '../../ui/Button';
import { useFormSubmit } from '../../../hooks/useFormSubmit';

interface UnlockAttendanceModalProps {
  isOpen: boolean;
  session: ClassSession | null;
  onClose: () => void;
  onConfirm: (sessionId: string, reason: string) => Promise<void>;
}

export function UnlockAttendanceModal({
  isOpen,
  session,
  onClose,
  onConfirm,
}: UnlockAttendanceModalProps) {
  const [reason, setReason] = useState('');
  const { isSubmitting, error, setError, reset: resetSubmit, submit } = useFormSubmit();

  useEffect(() => {
    if (!isOpen || !session) {
      setReason('');
      resetSubmit();
    }
  }, [isOpen, session, resetSubmit]);

  const handleClose = () => {
    setReason('');
    resetSubmit();
    onClose();
  };

  if (!isOpen || !session) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim() || reason.trim().length < 5) {
      setError('Vui lòng nhập lý do mở khóa điểm danh (tối thiểu 5 ký tự).');
      return;
    }

    const outcome = await submit(
      () => onConfirm(session.id, reason.trim()),
      'Lỗi khi mở khóa điểm danh.'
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
      headerClassName="border-b border-slate-200 bg-slate-50/80 px-6 py-4"
      bodyClassName="p-0"
      icon={
        <div className="p-2 bg-amber-500 text-white rounded-xl shadow-xs">
          <Unlock className="h-5 w-5" />
        </div>
      }
      title={<h3 className="text-base font-bold text-slate-900">Mở khóa Điểm danh</h3>}
      description={`Buổi ngày ${formatDate(session.sessionDate)} (${session.startTime} - ${session.endTime})`}
    >
      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        <FormErrorBanner error={error} />

        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800 leading-relaxed">
          <strong>Lưu ý:</strong> Sau khi mở khóa, giảng viên phụ trách lớp sẽ có thể sửa lại điểm danh của buổi học này và thực hiện chốt khóa lại sau khi hoàn tất.
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Lý do mở khóa điểm danh (Bắt buộc) *
          </label>
          <textarea
            required
            rows={3}
            placeholder="VD: Giảng viên báo nhầm lẫn danh sách học viên đi muộn, xin phép cập nhật lại..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
          />
        </div>

        <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
          <Button type="button" variant="outline" onClick={handleClose} disabled={isSubmitting}>
            Hủy
          </Button>
          <Button type="submit" variant="warning" isLoading={isSubmitting}>
            {isSubmitting ? 'Đang mở khóa...' : 'Xác nhận Mở khóa'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
