import { useState, useEffect, type FormEvent } from 'react';
import { Edit, GraduationCap } from 'lucide-react';
import type {
  ClassOffering,
  CourseSummary,
  CreateClassPayload,
  InstructorSummary,
  UpdateClassPayload,
} from '@/types/classOffering';
import { getApiErrorDetails } from '@/services/axiosClient';
import { validateClassDates, validateGradeWeights } from '@/utils/validation';
import { ClassGradePolicyFields } from './form/ClassGradePolicyFields';
import { Modal, FormErrorBanner } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { useFormSubmit } from '@/hooks/useFormSubmit';

interface ClassFormModalProps {
  isOpen: boolean;
  classOffering: ClassOffering | null;
  courses: CourseSummary[];
  instructors: InstructorSummary[];
  onClose: () => void;
  onCreate: (payload: CreateClassPayload) => Promise<void>;
  onUpdate: (id: string, payload: UpdateClassPayload) => Promise<void>;
}

function fieldClassName(hasError: boolean, extra = ''): string {
  return `w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${extra} ${
    hasError
      ? 'border-rose-400 bg-rose-50/30 text-rose-900 focus:border-rose-500 focus:ring-rose-500'
      : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-500'
  }`;
}

export function ClassFormModal({
  isOpen,
  classOffering,
  courses,
  instructors,
  onClose,
  onCreate,
  onUpdate,
}: ClassFormModalProps) {
  if (!isOpen) return null;

  return (
    <ClassFormModalContent
      key={classOffering ? `edit-${classOffering.id}` : 'create'}
      classOffering={classOffering}
      courses={courses}
      instructors={instructors}
      onClose={onClose}
      onCreate={onCreate}
      onUpdate={onUpdate}
    />
  );
}

function ClassFormModalContent({
  classOffering,
  courses,
  instructors,
  onClose,
  onCreate,
  onUpdate,
}: Omit<ClassFormModalProps, 'isOpen'>) {
  const isEdit = Boolean(classOffering);

  const [courseId, setCourseId] = useState(classOffering?.courseId || '');
  const [classCode, setClassCode] = useState(classOffering?.classCode || '');
  const [semester, setSemester] = useState(classOffering?.semester || 'Học kỳ II (2026 - 2027)');
  const [startDate, setStartDate] = useState(classOffering?.startDate || '');
  const [endDate, setEndDate] = useState(classOffering?.endDate || '');
  const [instructorId, setInstructorId] = useState(classOffering?.instructorId || '');
  const [maxCapacity, setMaxCapacity] = useState(classOffering?.maxCapacity ?? 40);
  const [cancelDeadline, setCancelDeadline] = useState(
    classOffering?.cancelDeadline ? classOffering.cancelDeadline.split('T')[0] : ''
  );
  const [minAttendancePct, setMinAttendancePct] = useState(classOffering?.minAttendancePct ?? 80.0);
  const [passScore, setPassScore] = useState(classOffering?.passScore ?? 5.0);
  const [midtermWeight, setMidtermWeight] = useState(classOffering?.midtermWeight ?? 0.3);
  const [finalWeight, setFinalWeight] = useState(classOffering?.finalWeight ?? 0.7);

  const { isSubmitting, error, fieldErrors, setError, setFieldErrors, reset, submit } =
    useFormSubmit();

  useEffect(() => {
    if (isEdit || !courseId) return;
    const selected = courses.find((c) => c.id === courseId);
    if (!selected) return;
    setPassScore(selected.passScore ?? 5.0);
    setMinAttendancePct(selected.minAttendancePct ?? 80.0);
    setMidtermWeight(selected.midtermWeight ?? 0.3);
    setFinalWeight(selected.finalWeight ?? 0.7);
    setClassCode((prev) => prev || `${selected.code}.O21`);
  }, [isEdit, courseId, courses]);

  const clearFieldError = (field: string) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const selectedCourse = courses.find((c) => c.id === courseId);
  const qualifiedInstructors = instructors.filter(
    (inst) =>
      inst.teachingActive &&
      (!courseId ||
        inst.teachableCourses.includes(courseId) ||
        (selectedCourse && inst.teachableCourses.includes(selectedCourse.code)))
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!classCode.trim()) {
      setError('Vui lòng nhập mã lớp học phần.');
      return;
    }
    if (!isEdit && !courseId) {
      setError('Vui lòng chọn môn học/học phần.');
      return;
    }
    if (!startDate || !endDate) {
      setError('Vui lòng chọn ngày bắt đầu và kết thúc.');
      return;
    }
    if (!cancelDeadline) {
      setError('Vui lòng chọn hạn chót hủy đăng ký.');
      return;
    }

    const validationErr = validateClassDates({ startDate, endDate, cancelDeadline });
    if (validationErr) {
      setError(validationErr);
      return;
    }

    const weightErr = validateGradeWeights(Number(midtermWeight), Number(finalWeight));
    if (weightErr) {
      setError(weightErr);
      return;
    }

    if (classOffering && Number(maxCapacity) < classOffering.enrolledCount) {
      setError(
        `Sĩ số tối đa không được nhỏ hơn số học viên đã đăng ký (${classOffering.enrolledCount} học viên).`
      );
      return;
    }

    let capturedDetail: ReturnType<typeof getApiErrorDetails> | null = null;
    const outcome = await submit(
      async () => {
        try {
          if (classOffering) {
            await onUpdate(classOffering.id, {
              classCode: classCode.trim().toUpperCase(),
              semester,
              startDate,
              endDate,
              maxCapacity: Number(maxCapacity),
              cancelDeadline,
              minAttendancePct: Number(minAttendancePct),
              passScore: Number(passScore),
              midtermWeight: Number(midtermWeight),
              finalWeight: Number(finalWeight),
            });
          } else {
            await onCreate({
              classCode: classCode.trim().toUpperCase(),
              courseId,
              semester,
              startDate,
              endDate,
              instructorId: instructorId || null,
              maxCapacity: Number(maxCapacity),
              cancelDeadline,
              minAttendancePct: Number(minAttendancePct),
              passScore: Number(passScore),
              midtermWeight: Number(midtermWeight),
              finalWeight: Number(finalWeight),
            });
          }
        } catch (err) {
          capturedDetail = getApiErrorDetails(
            err,
            classOffering ? 'Lỗi khi cập nhật lớp học' : 'Lỗi khi tạo lớp học phần'
          );
          throw err;
        }
      },
      classOffering ? 'Lỗi khi cập nhật lớp học' : 'Lỗi khi tạo lớp học phần'
    );

    if (outcome.ok) {
      onClose();
    } else if (capturedDetail) {
      const detail = capturedDetail as ReturnType<typeof getApiErrorDetails>;
      setError(detail.message);
      setFieldErrors(detail.fieldErrors);
    }
  };

  return (
    <Modal
      isOpen
      onClose={handleClose}
      disableClose={isSubmitting}
      maxWidth="2xl"
      headerClassName="border-b border-slate-100 px-6 py-4"
      bodyClassName="flex-1 overflow-y-auto p-0"
      icon={
        isEdit ? (
          <div className="p-2 bg-amber-50 text-amber-600 rounded-lg">
            <Edit className="h-5 w-5" />
          </div>
        ) : (
          <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
            <GraduationCap className="h-5 w-5" />
          </div>
        )
      }
      title={
        <h2 className="text-lg font-bold text-slate-900">
          {classOffering ? `Chỉnh sửa lớp ${classOffering.classCode}` : 'Tạo lớp học phần mới'}
        </h2>
      }
      description={
        classOffering
          ? `Môn học: ${classOffering.course.name} (${classOffering.course.code})`
          : undefined
      }
    >
      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        <FormErrorBanner error={error} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {!isEdit && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Môn học / Học phần <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={courseId}
                onChange={(e) => {
                  setCourseId(e.target.value);
                  clearFieldError('courseId');
                }}
                className={fieldClassName(Boolean(fieldErrors.courseId))}
              >
                <option value="">-- Chọn môn học --</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} - {c.name} ({c.credits} tín chỉ)
                  </option>
                ))}
              </select>
              {fieldErrors.courseId && (
                <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.courseId}</p>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Mã lớp học phần <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder={isEdit ? undefined : 'VD: SE101.O21'}
              value={classCode}
              onChange={(e) => {
                setClassCode(e.target.value);
                clearFieldError('classCode');
              }}
              className={fieldClassName(Boolean(fieldErrors.classCode), 'uppercase')}
            />
            {fieldErrors.classCode && (
              <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.classCode}</p>
            )}
          </div>

          {isEdit && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Học kỳ áp dụng <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={semester}
                onChange={(e) => {
                  setSemester(e.target.value);
                  clearFieldError('semester');
                }}
                className={fieldClassName(Boolean(fieldErrors.semester))}
              />
              {fieldErrors.semester && (
                <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.semester}</p>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {!isEdit && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Học kỳ áp dụng <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={semester}
                onChange={(e) => {
                  setSemester(e.target.value);
                  clearFieldError('semester');
                }}
                className={fieldClassName(Boolean(fieldErrors.semester))}
              />
              {fieldErrors.semester && (
                <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.semester}</p>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              {isEdit ? 'Sĩ số tối đa' : 'Sĩ số tối đa (1 - 500)'}{' '}
              <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              min={classOffering ? classOffering.enrolledCount || 1 : 1}
              max="500"
              required
              value={maxCapacity}
              onChange={(e) => {
                setMaxCapacity(Number(e.target.value));
                clearFieldError('maxCapacity');
              }}
              className={fieldClassName(Boolean(fieldErrors.maxCapacity))}
            />
            {fieldErrors.maxCapacity && (
              <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.maxCapacity}</p>
            )}
            {classOffering && (
              <p className="mt-1 text-[11px] text-slate-400">
                Đã có {classOffering.enrolledCount} học viên đăng ký
              </p>
            )}
          </div>

          {isEdit && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Hạn chót hủy đăng ký <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                value={cancelDeadline}
                onChange={(e) => {
                  setCancelDeadline(e.target.value);
                  clearFieldError('cancelDeadline');
                }}
                className={fieldClassName(Boolean(fieldErrors.cancelDeadline))}
              />
              {fieldErrors.cancelDeadline && (
                <p className="mt-1 text-xs font-medium text-rose-600">
                  {fieldErrors.cancelDeadline}
                </p>
              )}
            </div>
          )}
        </div>

        {!isEdit && (
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Giảng viên phụ trách{' '}
              <span className="text-slate-400 font-normal">(Có thể phân công sau trước khi Mở lớp)</span>
            </label>
            <select
              value={instructorId}
              onChange={(e) => {
                setInstructorId(e.target.value);
                clearFieldError('instructorId');
              }}
              className={fieldClassName(Boolean(fieldErrors.instructorId))}
            >
              <option value="">-- Chưa gán (Phân công sau) --</option>
              {qualifiedInstructors.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.fullName} ({inst.instructorCode} - {inst.department})
                </option>
              ))}
            </select>
            {fieldErrors.instructorId && (
              <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.instructorId}</p>
            )}
          </div>
        )}

        <div className={`grid grid-cols-1 gap-4 ${isEdit ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Ngày bắt đầu <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                clearFieldError('startDate');
              }}
              className={fieldClassName(Boolean(fieldErrors.startDate))}
            />
            {fieldErrors.startDate && (
              <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.startDate}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Ngày kết thúc <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              required
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                clearFieldError('endDate');
              }}
              className={fieldClassName(Boolean(fieldErrors.endDate))}
            />
            {fieldErrors.endDate && (
              <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.endDate}</p>
            )}
          </div>

          {!isEdit && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Hạn chót hủy đăng ký <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                value={cancelDeadline}
                onChange={(e) => {
                  setCancelDeadline(e.target.value);
                  clearFieldError('cancelDeadline');
                }}
                className={fieldClassName(Boolean(fieldErrors.cancelDeadline))}
              />
              {fieldErrors.cancelDeadline && (
                <p className="mt-1 text-xs font-medium text-rose-600">
                  {fieldErrors.cancelDeadline}
                </p>
              )}
            </div>
          )}
        </div>

        <ClassGradePolicyFields
          minAttendancePct={minAttendancePct}
          passScore={passScore}
          midtermWeight={midtermWeight}
          finalWeight={finalWeight}
          onMinAttendanceChange={setMinAttendancePct}
          onPassScoreChange={setPassScore}
        />

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <Button type="button" variant="outline" onClick={handleClose} disabled={isSubmitting}>
            Hủy bỏ
          </Button>
          <Button type="submit" isLoading={isSubmitting}>
            {isSubmitting ? (isEdit ? 'Đang lưu...' : 'Đang tạo...') : isEdit ? 'Lưu thay đổi' : 'Tạo lớp học'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
