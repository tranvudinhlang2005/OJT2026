import { useState, useEffect, useCallback } from 'react';
import { BookOpen } from 'lucide-react';
import type { CourseItem, CreateCoursePayload, UpdateCoursePayload } from '../../../types/course';
import { Modal, FormErrorBanner } from '../../ui/Modal';
import { Button } from '../../ui/Button';
import { useFormSubmit } from '../../../hooks/useFormSubmit';
import { validateGradeWeights } from '../../../utils/validation';

interface CourseFormModalProps {
  isOpen: boolean;
  course: CourseItem | null;
  onClose: () => void;
  onCreate: (payload: CreateCoursePayload) => Promise<void>;
  onUpdate: (id: string, payload: UpdateCoursePayload) => Promise<void>;
}

const inputClass =
  'w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600';

export function CourseFormModal({
  isOpen,
  course,
  onClose,
  onCreate,
  onUpdate,
}: CourseFormModalProps) {
  const isEdit = Boolean(course);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [credits, setCredits] = useState(3);
  const [durationHours, setDurationHours] = useState(45);
  const [minAttendancePct, setMinAttendancePct] = useState(80);
  const [passScore, setPassScore] = useState(5.0);
  const [midtermWeight, setMidtermWeight] = useState(0.3);
  const [finalWeight, setFinalWeight] = useState(0.7);
  const { isSubmitting, error, setError, reset: resetSubmit, submit } = useFormSubmit();

  const resetForm = useCallback(() => {
    setCode('');
    setName('');
    setCredits(3);
    setDurationHours(45);
    setMinAttendancePct(80);
    setPassScore(5.0);
    setMidtermWeight(0.3);
    setFinalWeight(0.7);
    resetSubmit();
  }, [resetSubmit]);

  useEffect(() => {
    if (!isOpen) {
      resetForm();
    } else if (course) {
      setCode(course.code);
      setName(course.name);
      setCredits(course.credits);
      setDurationHours(course.durationHours);
      setMinAttendancePct(course.minAttendancePct);
      setPassScore(course.passScore);
      setMidtermWeight(course.midtermWeight);
      setFinalWeight(course.finalWeight);
      resetSubmit();
    }
  }, [isOpen, course, resetForm, resetSubmit]);

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (validateGradeWeights(Number(midtermWeight), Number(finalWeight))) {
      setError('Tổng trọng số điểm giữa kỳ và cuối kỳ phải bằng 100% (1.0).');
      return;
    }

    const payloadBase = {
      name: name.trim(),
      credits: Number(credits),
      durationHours: Number(durationHours),
      minAttendancePct: Number(minAttendancePct),
      passScore: Number(passScore),
      midtermWeight: Number(midtermWeight),
      finalWeight: Number(finalWeight),
    };

    const outcome = await submit(
      async () => {
        if (course) {
          await onUpdate(course.id, { code: course.code, ...payloadBase });
        } else {
          await onCreate({ code: code.trim().toUpperCase(), ...payloadBase });
        }
      },
      course ? 'Có lỗi xảy ra khi cập nhật.' : 'Có lỗi xảy ra khi tạo khóa học.'
    );
    if (outcome.ok) {
      resetForm();
      onClose();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      disableClose={isSubmitting}
      maxWidth="lg"
      headerClassName="border-b border-slate-200 bg-slate-50/80 px-6 py-4"
      bodyClassName="flex-1 overflow-y-auto p-0"
      icon={
        <div className="p-2 bg-indigo-600 text-white rounded-xl shadow-xs">
          <BookOpen className="h-5 w-5" />
        </div>
      }
      title={
        <h3 className="text-base font-bold text-slate-900">
          {isEdit ? 'Chỉnh sửa Môn học' : 'Thêm Môn học Mới'}
        </h3>
      }
      description={
        course ? (
          <>
            Mã môn: <strong className="text-indigo-600">{course.code}</strong>
          </>
        ) : undefined
      }
    >
      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        <FormErrorBanner error={error} />

        {!isEdit && (
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Mã môn học *</label>
            <input
              type="text"
              required
              placeholder="VD: CS101, JAVA101"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className={inputClass}
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Tên môn học / Học phần *</label>
          <input
            type="text"
            required
            placeholder="VD: Lập trình Java Căn bản"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Số tín chỉ *</label>
            <input
              type="number"
              min="1"
              max="10"
              required
              value={credits}
              onChange={(e) => {
                const c = Number(e.target.value);
                setCredits(c);
                setDurationHours(c * 15);
              }}
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Thời lượng (giờ) *</label>
            <input
              type="number"
              min="5"
              required
              value={durationHours}
              onChange={(e) => setDurationHours(Number(e.target.value))}
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Chuyên cần tối thiểu (%) *</label>
            <input
              type="number"
              min="50"
              max="100"
              required
              value={minAttendancePct}
              onChange={(e) => setMinAttendancePct(Number(e.target.value))}
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Điểm đạt (0-10) *</label>
            <input
              type="number"
              step="0.1"
              min="0"
              max="10"
              required
              value={passScore}
              onChange={(e) => setPassScore(Number(e.target.value))}
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Trọng số Giữa kỳ *</label>
            <input
              type="number"
              step="0.05"
              min="0"
              max="1"
              required
              value={midtermWeight}
              onChange={(e) => {
                const m = Number(e.target.value);
                setMidtermWeight(m);
                setFinalWeight(Math.round((1 - m) * 100) / 100);
              }}
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Trọng số Cuối kỳ *</label>
            <input
              type="number"
              step="0.05"
              min="0"
              max="1"
              required
              value={finalWeight}
              onChange={(e) => setFinalWeight(Number(e.target.value))}
              className={inputClass}
            />
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
          <Button type="button" variant="outline" onClick={handleClose} disabled={isSubmitting}>
            Hủy
          </Button>
          <Button type="submit" isLoading={isSubmitting}>
            {isSubmitting ? (isEdit ? 'Đang lưu...' : 'Đang tạo...') : isEdit ? 'Lưu thay đổi' : 'Tạo môn học'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
