import { useEffect } from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import type { ClassOffering } from '../../../types/classOffering';
import { Modal, FormErrorBanner } from '../../ui/Modal';
import { Button } from '../../ui/Button';
import { useFormSubmit } from '../../../hooks/useFormSubmit';

interface DeleteClassModalProps {
  isOpen: boolean;
  classOffering: ClassOffering | null;
  onClose: () => void;
  onSubmit: (id: string) => Promise<void>;
}

export function DeleteClassModal({
  isOpen,
  classOffering,
  onClose,
  onSubmit,
}: DeleteClassModalProps) {
  const { isSubmitting, error, reset: resetSubmit, submit } = useFormSubmit();

  useEffect(() => {
    if (!isOpen || !classOffering) {
      resetSubmit();
    }
  }, [isOpen, classOffering, resetSubmit]);

  const handleClose = () => {
    resetSubmit();
    onClose();
  };

  if (!isOpen || !classOffering) return null;

  const handleDelete = async () => {
    const outcome = await submit(() => onSubmit(classOffering.id), 'Lỗi khi xóa lớp');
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
        <div className="p-2 bg-rose-50 text-rose-600 rounded-lg">
          <Trash2 className="h-5 w-5" />
        </div>
      }
      title={<h2 className="text-base font-bold text-slate-900">Xóa lớp học bản nháp</h2>}
      description={`Mã lớp: ${classOffering.classCode}`}
      footer={
        <>
          <Button type="button" variant="outline" size="sm" onClick={handleClose} disabled={isSubmitting}>
            Hủy bỏ
          </Button>
          <Button type="button" variant="danger" size="sm" onClick={handleDelete} isLoading={isSubmitting}>
            {isSubmitting ? 'Đang xóa...' : 'Xác nhận xóa vĩnh viễn'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <FormErrorBanner error={error} />

        <div className="text-sm text-slate-600 space-y-2">
          <p>
            Bạn có chắc chắn muốn xóa vĩnh viễn lớp học phần{' '}
            <strong className="text-slate-900">{classOffering.classCode}</strong> ({classOffering.course.name})?
          </p>
          <div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800 border border-amber-200/80">
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
              <div>
                <p className="font-semibold">Xóa vật lý hoàn toàn:</p>
                <p>
                  Toàn bộ các buổi học (`Sessions`) liên kết với lớp này cũng sẽ bị xóa. Thao tác này không thể hoàn tác.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
