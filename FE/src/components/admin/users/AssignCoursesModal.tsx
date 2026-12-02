import React, { useState, useEffect } from 'react';
import { BookOpen, Check, Loader2 } from 'lucide-react';
import type { ManagedUser } from '../../../types/user';
import type { CourseItem } from '../../../types/course';
import { userService } from '../../../services/userService';
import { getApiErrorMessage } from '../../../services/axiosClient';
import { courseService } from '../../../services/courseService';
import { Modal, FormErrorBanner } from '../../ui/Modal';
import { Button } from '../../ui/Button';
import { useFormSubmit } from '../../../hooks/useFormSubmit';

interface AssignCoursesModalProps {
  isOpen: boolean;
  user: ManagedUser | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const AssignCoursesModal: React.FC<AssignCoursesModalProps> = ({
  isOpen,
  user,
  onClose,
  onSuccess,
}) => {
  if (!isOpen || !user || user.role !== 'INSTRUCTOR') return null;

  return <AssignCoursesModalContent key={user.id} user={user} onClose={onClose} onSuccess={onSuccess} />;
};

const AssignCoursesModalContent: React.FC<{
  user: ManagedUser;
  onClose: () => void;
  onSuccess: () => void;
}> = ({ user, onClose, onSuccess }) => {
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { isSubmitting, error, setError, reset: resetSubmit, submit } = useFormSubmit();

  const handleClose = () => {
    setSelectedIds([]);
    resetSubmit();
    onClose();
  };

  useEffect(() => {
    let isMounted = true;

    const loadData = async () => {
      try {
        setIsLoading(true);
        setError(null);

        const allCourses = await courseService.getCourses({ isActive: true });
        if (!isMounted) return;
        setCourses(allCourses);

        if (user.instructorProfile?.id) {
          const detail = await userService.getInstructorById(user.instructorProfile.id);
          if (isMounted && detail.courses) {
            setSelectedIds(detail.courses.map((c) => c.id));
          }
        }
      } catch (err: unknown) {
        if (isMounted) {
          setError(getApiErrorMessage(err, 'Không thể tải danh sách môn học'));
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    loadData();

    return () => {
      isMounted = false;
    };
  }, [user, setError]);

  const toggleCourse = (idNum: number) => {
    setSelectedIds((prev) =>
      prev.includes(idNum) ? prev.filter((id) => id !== idNum) : [...prev, idNum]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user.instructorProfile?.id) {
      setError('Tài khoản này chưa có hồ sơ giảng viên');
      return;
    }

    const instructorId = user.instructorProfile.id;
    const outcome = await submit(
      () => userService.assignInstructorCourses(instructorId, selectedIds),
      'Có lỗi khi phân công môn học'
    );
    if (outcome.ok) {
      onSuccess();
      handleClose();
    }
  };

  return (
    <Modal
      isOpen
      onClose={handleClose}
      disableClose={isSubmitting}
      maxWidth="lg"
      headerClassName="border-b border-slate-200 px-6 py-4"
      bodyClassName="p-0"
      icon={
        <span className="text-indigo-600">
          <BookOpen className="h-5 w-5" />
        </span>
      }
      title={<span className="text-indigo-600 font-semibold text-base">Phân công môn giảng dạy</span>}
    >
      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
          <p>
            Giảng viên: <strong className="text-slate-900">{user.fullName}</strong> (
            {user.instructorProfile?.instructorCode || user.username})
          </p>
          <p className="mt-1">
            Khoa:{' '}
            <span className="font-medium text-slate-700">
              {user.instructorProfile?.department || 'Chưa cập nhật'}
            </span>
          </p>
        </div>

        <FormErrorBanner error={error} />

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-2">
            Danh sách môn học được phép giảng dạy ({selectedIds.length} môn đã chọn):
          </label>

          {isLoading ? (
            <div className="flex h-40 items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
            </div>
          ) : courses.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
              Không có môn học khả dụng nào trong hệ thống
            </div>
          ) : (
            <div className="max-h-60 overflow-y-auto space-y-2 rounded-xl border border-slate-200 p-2">
              {courses.map((course) => {
                const idNum = Number(course.id);
                const isChecked = selectedIds.includes(idNum);
                return (
                  <div
                    key={course.id}
                    onClick={() => toggleCourse(idNum)}
                    className={`flex items-center justify-between p-2.5 rounded-lg cursor-pointer transition border ${
                      isChecked
                        ? 'border-indigo-300 bg-indigo-50/60 text-indigo-900'
                        : 'border-slate-100 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div>
                      <div className="font-semibold text-xs">
                        {course.code} - {course.name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {course.credits} tín chỉ ({course.durationHours} giờ)
                      </div>
                    </div>
                    <div
                      className={`h-5 w-5 rounded-md flex items-center justify-center border transition ${
                        isChecked ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-300 bg-white'
                      }`}
                    >
                      {isChecked && <Check className="h-3.5 w-3.5" />}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
          <Button type="button" variant="outline" size="sm" onClick={handleClose} disabled={isSubmitting}>
            Hủy
          </Button>
          <Button type="submit" size="sm" isLoading={isSubmitting} disabled={isLoading}>
            {isSubmitting ? 'Đang lưu...' : 'Lưu phân công'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
