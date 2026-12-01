import { useState, useEffect } from 'react';
import { AlertTriangle, Send } from 'lucide-react';
import { Modal, FormErrorBanner } from '../../ui/Modal';
import { Button } from '../../ui/Button';
import { useFormSubmit } from '../../../hooks/useFormSubmit';

interface ReturnResultModalProps {
  isOpen: boolean;
  classCode: string;
  courseName: string;
  onClose: () => void;
  onSubmit: (reason: string) => Promise<void>;
}

export function ReturnResultModal({
  isOpen,
  classCode,
  courseName,
  onClose,
  onSubmit,
}: ReturnResultModalProps) {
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

  if (!isOpen) return null;

  const charCount = reason.trim().length;
  const isReasonValid = charCount >= 10;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isReasonValid) {
      setError('Vui lòng nhập lý do tối thiểu 10 ký tự.');
      return;
    }

    const outcome = await submit(() => onSubmit(reason), 'Có lỗi xảy ra khi trả kết quả');
    if (outcome.ok) {
      handleClose();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      disableClose={isSubmitting}
      maxWidth="lg"
      bodyClassName="p-0"
      icon={
        <div className="rounded-lg bg-rose-50 p-2 text-rose-600">
          <AlertTriangle className="h-5 w-5" />
        </div>
      }
      title={<h3 className="text-base font-bold text-slate-900">Trả về yêu cầu chỉnh sửa</h3>}
      description={`Bảng điểm lớp ${classCode}`}
    >
      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-200 text-xs text-slate-600">
          <span className="font-semibold text-slate-900">Lớp học phần:</span> {classCode} - {courseName}
          <p className="mt-1 text-slate-500">
            Bảng điểm sẽ được chuyển về trạng thái <strong>Bản nháp</strong>. Giảng viên phụ trách sẽ nhận được lý do này để rà soát và cập nhật lại điểm.
          </p>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="return-reason" className="text-xs font-bold text-slate-700">
              Lý do trả về <span className="text-rose-500">*</span>
            </label>
            <span className={`text-[11px] font-semibold ${isReasonValid ? 'text-emerald-600' : 'text-slate-400'}`}>
              {charCount}/10 ký tự tối thiểu
            </span>
          </div>
          <textarea
            id="return-reason"
            rows={4}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Nhập chi tiết sai lệch điểm, lý do cần sửa (ví dụ: Thiếu điểm sinh viên SV..., sai tỷ lệ trọng số giữa kỳ, v.v.)..."
            className="w-full rounded-xl border border-slate-300 p-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-rose-500 focus:outline-hidden focus:ring-1 focus:ring-rose-500"
          />
        </div>

        <FormErrorBanner error={error} />

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <Button type="button" variant="outline" size="sm" onClick={handleClose} disabled={isSubmitting}>
            Hủy bỏ
          </Button>
          <Button
            type="submit"
            variant="danger"
            size="sm"
            isLoading={isSubmitting}
            disabled={!isReasonValid}
            leftIcon={!isSubmitting ? <Send className="h-3.5 w-3.5" /> : undefined}
          >
            {isSubmitting ? 'Đang gửi...' : 'Xác nhận trả về'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
