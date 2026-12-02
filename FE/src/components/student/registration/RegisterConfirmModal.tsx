import type { OpenClass } from '@/types/student';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';

interface RegisterConfirmModalProps {
  registeringClass: OpenClass | null;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function RegisterConfirmModal({
  registeringClass,
  isSubmitting,
  onClose,
  onConfirm,
}: RegisterConfirmModalProps) {
  if (!registeringClass) return null;

  return (
    <Modal
      isOpen
      onClose={onClose}
      disableClose={isSubmitting}
      maxWidth="md"
      title={<h3 className="text-base font-bold text-slate-800">Xác nhận đăng ký học phần</h3>}
      footer={
        <>
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
            Hủy
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={onConfirm}
            isLoading={isSubmitting}
            className="bg-blue-600 hover:bg-blue-700"
          >
            {isSubmitting ? 'Đang đăng ký...' : 'Xác nhận đăng ký'}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-xs text-slate-600">
        <div className="rounded-lg bg-slate-50 p-3 space-y-1.5 border border-slate-100">
          <div className="font-semibold text-slate-900 text-sm">
            [{registeringClass.courseCode}] {registeringClass.courseName}
          </div>
          <div>
            <span className="font-medium text-slate-700">Mã lớp:</span> {registeringClass.classCode}
          </div>
          <div>
            <span className="font-medium text-slate-700">Học kỳ:</span> {registeringClass.semester}
          </div>
          <div>
            <span className="font-medium text-slate-700">Thời gian:</span> {registeringClass.timeSlot}
          </div>
          <div>
            <span className="font-medium text-slate-700">Giảng viên:</span>{' '}
            {registeringClass.teacherName}
          </div>
        </div>
        <p className="text-slate-500">
          Vui lòng kiểm tra kỹ thời khóa biểu để tránh trùng lịch học với các học phần khác.
        </p>
      </div>
    </Modal>
  );
}
