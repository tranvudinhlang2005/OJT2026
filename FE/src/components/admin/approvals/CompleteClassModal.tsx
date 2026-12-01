import { useEffect } from 'react';
import { CheckCircle2, Lock } from 'lucide-react';
import { Modal, FormErrorBanner } from '../../ui/Modal';
import { Button } from '../../ui/Button';
import { useFormSubmit } from '../../../hooks/useFormSubmit';

interface CompleteClassModalProps {
  isOpen: boolean;
  classCode: string;
  courseName: string;
  studentsCount: number;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export function CompleteClassModal({
  isOpen,
  classCode,
  courseName,
  studentsCount,
  onClose,
  onConfirm,
}: CompleteClassModalProps) {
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

  if (!isOpen) return null;

  const handleConfirm = async () => {
    const outcome = await submit(onConfirm, 'Có lỗi xảy ra khi hoàn tất lớp học');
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
      icon={
        <div className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
          <Lock className="h-5 w-5" />
        </div>
      }
      title={<h3 className="text-base font-bold text-slate-900">Hoàn tất & Đóng lớp học</h3>}
      description={`Mã lớp: ${classCode}`}
      footer={
        <>
          <Button type="button" variant="outline" size="sm" onClick={handleClose} disabled={isSubmitting}>
            Hủy bỏ
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleConfirm}
            isLoading={isSubmitting}
            leftIcon={!isSubmitting ? <Lock className="h-3.5 w-3.5" /> : undefined}
          >
            {isSubmitting ? 'Đang xử lý...' : 'Xác nhận đóng lớp'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-200 text-xs text-slate-600 space-y-1.5">
          <p>
            <span className="font-semibold text-slate-900">Môn học:</span> {courseName}
          </p>
          <p>
            <span className="font-semibold text-slate-900">Sĩ số học viên:</span> {studentsCount} học viên
          </p>
        </div>

        <div className="rounded-xl bg-amber-50 p-3.5 border border-amber-200 text-xs text-amber-800">
          <p className="font-semibold flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-amber-600" />
            Lưu ý quy trình hoàn tất:
          </p>
          <ul className="mt-1.5 list-disc pl-4 space-y-1 text-amber-700">
            <li>Lớp học phần sẽ chuyển sang trạng thái <strong>Đã đóng</strong>.</li>
            <li>Toàn bộ {studentsCount} học viên sẽ được ghi nhận hoàn tất khóa học.</li>
            <li>Điểm số và kết quả sẽ được lưu trữ vĩnh viễn và không thể sửa đổi sau khi đóng.</li>
          </ul>
        </div>

        <FormErrorBanner error={error} />
      </div>
    </Modal>
  );
}
