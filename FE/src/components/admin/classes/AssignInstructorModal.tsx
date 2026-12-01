import { useState, useEffect } from 'react';
import { Loader2, UserCheck } from 'lucide-react';
import type { ClassOffering, InstructorSummary } from '../../../types/classOffering';
import { classService } from '../../../services/classService';
import { Modal, FormErrorBanner } from '../../ui/Modal';
import { Button } from '../../ui/Button';
import { useFormSubmit } from '../../../hooks/useFormSubmit';

interface AssignInstructorModalProps {
  isOpen: boolean;
  classOffering: ClassOffering | null;
  instructors?: InstructorSummary[];
  onClose: () => void;
  onSubmit: (classId: string, instructorId: string | null) => Promise<void>;
}

export function AssignInstructorModal({
  isOpen,
  classOffering,
  onClose,
  onSubmit,
}: AssignInstructorModalProps) {
  const [selectedInstructorId, setSelectedInstructorId] = useState<string>('');
  const [qualifiedInstructors, setQualifiedInstructors] = useState<InstructorSummary[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const { isSubmitting, error, setError, reset: resetSubmit, submit } = useFormSubmit();

  useEffect(() => {
    if (!isOpen || !classOffering) {
      setSelectedInstructorId('');
      setQualifiedInstructors([]);
      setIsLoading(false);
      resetSubmit();
      return;
    }

    setSelectedInstructorId(classOffering.instructorId || '');
    resetSubmit();
    setIsLoading(true);
    classService
      .getInstructors({ courseId: classOffering.courseId, isActive: true })
      .then((data) => {
        setQualifiedInstructors(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        setError('Không thể tải danh sách giảng viên.');
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [isOpen, classOffering, resetSubmit, setError]);

  const handleClose = () => {
    setSelectedInstructorId('');
    setQualifiedInstructors([]);
    setIsLoading(false);
    resetSubmit();
    onClose();
  };

  if (!isOpen || !classOffering) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const outcome = await submit(
      () => onSubmit(classOffering.id, selectedInstructorId || null),
      'Lỗi khi phân công giảng viên'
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
      maxWidth="lg"
      bodyClassName="p-0"
      icon={
        <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
          <UserCheck className="h-5 w-5" />
        </div>
      }
      title={<h2 className="text-lg font-bold text-slate-900">Phân công Giảng viên</h2>}
      description={`Lớp ${classOffering.classCode} • ${classOffering.course.name}`}
    >
      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        <FormErrorBanner error={error} />

        <div>
          <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
            Chọn giảng viên giảng dạy
          </label>
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {classOffering.status === 'DRAFT' && (
              <label
                className={`flex items-center justify-between p-3 rounded-xl border text-sm cursor-pointer transition ${
                  selectedInstructorId === ''
                    ? 'border-indigo-600 bg-indigo-50/40 text-indigo-900'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="instructor"
                    value=""
                    checked={selectedInstructorId === ''}
                    onChange={() => setSelectedInstructorId('')}
                    className="text-indigo-600 focus:ring-indigo-500"
                  />
                  <div>
                    <p className="font-medium text-slate-700">Chưa phân công (Gán sau)</p>
                    <p className="text-xs text-slate-400">Giữ lớp ở dạng chưa có giảng viên</p>
                  </div>
                </div>
              </label>
            )}

            {isLoading ? (
              <div className="flex items-center justify-center p-6 text-slate-500">
                <Loader2 className="h-5 w-5 animate-spin mr-2" />
                <span className="text-sm">Đang tải danh sách giảng viên...</span>
              </div>
            ) : qualifiedInstructors.length === 0 ? (
              <p className="text-sm text-amber-600 p-3 bg-amber-50 rounded-xl border border-amber-200">
                Không tìm thấy giảng viên nào có chuyên môn cho học phần này trong hệ thống.
              </p>
            ) : (
              qualifiedInstructors.map((inst) => {
                const isSelected = selectedInstructorId === inst.id;
                const isCurrent = classOffering.instructorId === inst.id;

                return (
                  <label
                    key={inst.id}
                    className={`flex items-center justify-between p-3 rounded-xl border text-sm cursor-pointer transition ${
                      !inst.teachingActive
                        ? 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed'
                        : isSelected
                          ? 'border-indigo-600 bg-indigo-50/40 text-indigo-900'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="instructor"
                        disabled={!inst.teachingActive}
                        value={inst.id}
                        checked={isSelected}
                        onChange={() => setSelectedInstructorId(inst.id)}
                        className="text-indigo-600 focus:ring-indigo-500"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-slate-900">{inst.fullName}</p>
                          {isCurrent && (
                            <span className="text-[10px] bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded font-medium">
                              Đang phụ trách
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
                          Mã: {inst.instructorCode} • {inst.department}
                        </p>
                      </div>
                    </div>
                    {!inst.teachingActive && (
                      <span className="text-[11px] text-rose-600 font-medium">Tạm ngừng nhận lớp</span>
                    )}
                  </label>
                );
              })
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <Button type="button" variant="outline" onClick={handleClose} disabled={isSubmitting}>
            Hủy bỏ
          </Button>
          <Button type="submit" isLoading={isSubmitting}>
            {isSubmitting ? 'Đang cập nhật...' : 'Xác nhận phân công'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
