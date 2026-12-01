import { useState, useEffect } from 'react';
import { Users } from 'lucide-react';
import type { ClassOffering } from '../../../types/classOffering';
import { Modal, FormErrorBanner } from '../../ui/Modal';
import { Button } from '../../ui/Button';
import { useFormSubmit } from '../../../hooks/useFormSubmit';

interface ChangeCapacityModalProps {
  isOpen: boolean;
  classOffering: ClassOffering | null;
  onClose: () => void;
  onSubmit: (classId: string, maxCapacity: number) => Promise<void>;
}

export function ChangeCapacityModal({
  isOpen,
  classOffering,
  onClose,
  onSubmit,
}: ChangeCapacityModalProps) {
  const [maxCapacity, setMaxCapacity] = useState(40);
  const { isSubmitting, error, setError, reset: resetSubmit, submit } = useFormSubmit();

  useEffect(() => {
    if (!isOpen || !classOffering) {
      setMaxCapacity(40);
      resetSubmit();
    } else {
      setMaxCapacity(classOffering.maxCapacity);
      resetSubmit();
    }
  }, [isOpen, classOffering, resetSubmit]);

  const handleClose = () => {
    setMaxCapacity(40);
    resetSubmit();
    onClose();
  };

  if (!isOpen || !classOffering) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const capNum = Number(maxCapacity);
    if (capNum < classOffering.enrolledCount) {
      setError(
        `Sĩ số tối đa (${capNum}) không được nhỏ hơn số học viên hiện đã đăng ký (${classOffering.enrolledCount}).`
      );
      return;
    }
    if (capNum < 1 || capNum > 500) {
      setError('Sĩ số lớp phải nằm trong khoảng từ 1 đến 500 học viên.');
      return;
    }

    const outcome = await submit(
      () => onSubmit(classOffering.id, capNum),
      'Lỗi khi điều chỉnh sĩ số.'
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
        <div className="p-2 bg-indigo-600 text-white rounded-xl shadow-xs">
          <Users className="h-5 w-5" />
        </div>
      }
      title={<h3 className="text-base font-bold text-slate-900">Điều chỉnh Sĩ số Lớp</h3>}
      description={
        <>
          Mã lớp: <strong className="text-indigo-600">{classOffering.classCode}</strong>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4">
        <FormErrorBanner error={error} />

        <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs">
          <div>
            <span className="text-slate-500 block">Sĩ số tối đa hiện tại:</span>
            <strong className="text-base text-slate-800">{classOffering.maxCapacity}</strong> chỗ
          </div>
          <div>
            <span className="text-slate-500 block">Đã ghi danh:</span>
            <strong className="text-base text-indigo-600">{classOffering.enrolledCount}</strong> học viên
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Sĩ số tối đa mới (1 - 500) *
          </label>
          <input
            type="number"
            min={classOffering.enrolledCount || 1}
            max="500"
            required
            value={maxCapacity}
            onChange={(e) => setMaxCapacity(Number(e.target.value))}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
          />
          <p className="mt-1 text-[11px] text-slate-400">
            Không được giảm thấp hơn số lượng {classOffering.enrolledCount} học viên hiện có.
          </p>
        </div>

        <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
          <Button type="button" variant="outline" onClick={handleClose} disabled={isSubmitting}>
            Hủy
          </Button>
          <Button type="submit" isLoading={isSubmitting}>
            {isSubmitting ? 'Đang lưu...' : 'Lưu sĩ số mới'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
