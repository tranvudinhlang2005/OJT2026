import type { UserRole } from '../types/auth';
import type { StudentStatus } from '../types/user';

export const CLASS_STATUS = {
  DRAFT: 'DRAFT',
  OPEN: 'OPEN',
  IN_PROGRESS: 'IN_PROGRESS',
  CLOSED: 'CLOSED',
  CANCELLED: 'CANCELLED',
} as const;

export type ClassStatusType = (typeof CLASS_STATUS)[keyof typeof CLASS_STATUS];

export const CLASS_STATUS_LABELS: Record<ClassStatusType, string> = {
  DRAFT: 'Bản nháp',
  OPEN: 'Đang mở ĐK',
  IN_PROGRESS: 'Đang học',
  CLOSED: 'Đã kết thúc',
  CANCELLED: 'Đã hủy',
};

export const GRADING_STATUS = {
  DRAFT: 'DRAFT',
  SUBMITTED: 'SUBMITTED',
  CONFIRMED: 'CONFIRMED',
} as const;

export const GRADING_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Bản nháp',
  SUBMITTED: 'Chờ phê duyệt',
  CONFIRMED: 'Đã phê duyệt',
};

export function getGradingStatusLabel(status: string | null | undefined): string {
  if (!status) return 'Chưa cập nhật';
  return GRADING_STATUS_LABELS[status] || status;
}

export const ATTENDANCE_MARKS = {
  PRESENT: 'PRESENT',
  LATE: 'LATE',
  ABSENT: 'ABSENT',
} as const;

export type AttendanceMarkType = (typeof ATTENDANCE_MARKS)[keyof typeof ATTENDANCE_MARKS];

export function toCanonicalAttendanceMark(status: string | null | undefined): AttendanceMarkType {
  const upper = (status || '').toUpperCase();
  if (upper === 'PRESENT' || upper === 'LATE' || upper === 'ABSENT') {
    return upper;
  }
  return 'PRESENT';
}

export const ENROLLMENT_STATUS = {
  ENROLLED: 'ENROLLED',
  CANCELLED: 'CANCELLED',
  COMPLETED: 'COMPLETED',
} as const;

export type EnrollmentStatusType = (typeof ENROLLMENT_STATUS)[keyof typeof ENROLLMENT_STATUS];

export const ENROLLMENT_STATUS_LABELS: Record<EnrollmentStatusType, string> = {
  ENROLLED: 'Đang đăng ký',
  CANCELLED: 'Đã hủy',
  COMPLETED: 'Đã hoàn thành',
};

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  TRAINING_ADMIN: 'Quản trị viên đào tạo',
  TRAINING_MANAGER: 'Trưởng ban đào tạo',
  INSTRUCTOR: 'Giảng viên',
  STUDENT: 'Học viên',
};

export const STUDENT_STATUS_LABELS: Record<StudentStatus, string> = {
  ACTIVE: 'Đang học bình thường',
  SUSPENDED: 'Tạm ngưng học vụ',
  INACTIVE: 'Đã thôi học / Nghỉ học',
};
