import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  fetchTeacherScheduleSessions,
  isAttendanceConflict,
  notifyAttendanceError,
} from './useTeacherQueries';
import { scheduleService } from '@/services/scheduleService';
import { classService } from '@/services/classService';
import { attendanceService, type AttendanceSheet } from '@/services/attendanceService';
import type { ClassOffering } from '@/types/classOffering';

vi.mock('@/services/scheduleService', () => ({
  scheduleService: {
    getMySchedule: vi.fn(),
  },
}));

vi.mock('@/services/classService', () => ({
  classService: {
    getClasses: vi.fn(),
    getSessions: vi.fn(),
  },
}));

vi.mock('@/services/attendanceService', () => ({
  attendanceService: {
    getAttendance: vi.fn(),
  },
  hasSavedAttendanceMarks: (sheet: AttendanceSheet) =>
    Boolean(sheet.attendanceLocked || sheet.items.some((it) => Boolean(it.markedAt))),
}));

function toVietnamIso(year: number, month: number, day: number, hour: number, minute: number): string {
  return new Date(Date.UTC(year, month - 1, day, hour - 7, minute, 0)).toISOString();
}

function makeClassOffering(id: string, classCode: string, courseCode: string, courseName: string): ClassOffering {
  return {
    id,
    classCode,
    courseId: id,
    course: {
      id,
      code: courseCode,
      name: courseName,
      credits: 3,
      department: 'CNTT',
    },
    semester: '2026-HK1',
    startDate: '2026-11-30',
    endDate: '2027-01-04',
    maxCapacity: 25,
    enrolledCount: 5,
    status: 'IN_PROGRESS',
    cancelDeadline: toVietnamIso(2026, 11, 28, 17, 0),
    minAttendancePct: 80,
    passScore: 5,
    midtermWeight: 40,
    finalWeight: 60,
    gradingStatus: 'DRAFT',
    createdAt: toVietnamIso(2026, 11, 1, 7, 0),
    updatedAt: toVietnamIso(2026, 11, 1, 7, 0),
  };
}

function makeAttendanceSheet(overrides: {
  sessionId?: string;
  classId?: string;
  classCode?: string;
  attendanceLocked?: boolean;
  version?: number;
  status?: 'PRESENT' | 'LATE' | 'ABSENT' | null;
  markedAt?: string | null;
}): AttendanceSheet {
  return {
    sessionId: overrides.sessionId ?? '6',
    classId: overrides.classId ?? '7',
    classCode: overrides.classCode ?? 'JAVA101-P01',
    sessionDate: '2026-11-30',
    startTime: '13:30',
    endTime: '16:30',
    attendanceLocked: overrides.attendanceLocked ?? false,
    version: overrides.version ?? 0,
    items: [
      {
        studentId: '21',
        studentCode: 'SV021',
        fullName: 'Tô Ngọc Trâm',
        enrollmentStatus: 'ENROLLED',
        status: overrides.status ?? null,
        markedAt: overrides.markedAt ?? null,
      },
    ],
  };
}

describe('fetchTeacherScheduleSessions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(scheduleService.getMySchedule).mockResolvedValue([
      {
        id: 'sched-1',
        sessionDate: '2026-11-30',
        startTime: '13:30',
        endTime: '16:30',
        roomCode: 'R101',
        classCode: 'JAVA101-P01',
        courseName: 'Lập trình Java cơ bản',
        topic: 'Buổi 1',
      },
    ]);
    vi.mocked(classService.getClasses).mockResolvedValue([
      makeClassOffering('7', 'JAVA101-P01', 'JAVA101', 'Lập trình Java cơ bản'),
    ]);
    vi.mocked(classService.getSessions).mockResolvedValue([
      {
        id: '6',
        classId: '7',
        sessionDate: '2026-11-30',
        startTime: '13:30:00',
        endTime: '16:30:00',
        roomId: '1',
        roomCode: 'R101',
        topic: 'Buổi 1',
        attendanceLocked: false,
      },
    ]);
  });

  it('marks unlocked session as completed when attendance has been saved with markedAt', async () => {
    vi.mocked(attendanceService.getAttendance).mockResolvedValue(
      makeAttendanceSheet({
        version: 1,
        status: 'PRESENT',
        markedAt: toVietnamIso(2026, 11, 30, 21, 18),
      })
    );

    const sessions = await fetchTeacherScheduleSessions('2026-11-30', '2026-12-06');
    expect(sessions[0].attendanceStatus).toBe('completed');
    expect(sessions[0].attendanceLocked).toBe(false);
  });

  it('keeps unlocked session as in_progress when attendance has not been saved yet', async () => {
    vi.mocked(attendanceService.getAttendance).mockResolvedValue(makeAttendanceSheet({}));

    const sessions = await fetchTeacherScheduleSessions('2026-11-30', '2026-12-06');
    expect(sessions[0].attendanceStatus).toBe('in_progress');
    expect(sessions[0].attendanceLocked).toBe(false);
  });

  it('matches sessions by class identity when two classes share the same date and start time', async () => {
    vi.mocked(scheduleService.getMySchedule).mockResolvedValue([
      {
        id: 'sched-1',
        sessionDate: '2026-11-30',
        startTime: '13:30',
        endTime: '16:30',
        roomCode: 'R101',
        classCode: 'JAVA101-P01',
        courseName: 'Lập trình Java cơ bản',
        topic: 'Buổi 1',
      },
      {
        id: 'sched-2',
        sessionDate: '2026-11-30',
        startTime: '13:30',
        endTime: '16:30',
        roomCode: 'R102',
        classCode: 'PY101-P01',
        courseName: 'Python cơ bản',
        topic: 'Buổi 1',
      },
    ]);
    vi.mocked(classService.getClasses).mockImplementation(async (params) => {
      if (params?.keyword === 'JAVA101-P01') {
        return [makeClassOffering('7', 'JAVA101-P01', 'JAVA101', 'Lập trình Java cơ bản')];
      }
      return [makeClassOffering('8', 'PY101-P01', 'PY101', 'Python cơ bản')];
    });
    vi.mocked(classService.getSessions).mockImplementation(async (classId) => {
      if (String(classId) === '7') {
        return [
          {
            id: '6',
            classId: '7',
            sessionDate: '2026-11-30',
            startTime: '13:30:00',
            endTime: '16:30:00',
            roomId: '1',
            roomCode: 'R101',
            topic: 'Buổi 1',
            attendanceLocked: true,
          },
        ];
      }
      return [
        {
          id: '9',
          classId: '8',
          sessionDate: '2026-11-30',
          startTime: '13:30:00',
          endTime: '16:30:00',
          roomId: '2',
          roomCode: 'R102',
          topic: 'Buổi 1',
          attendanceLocked: false,
        },
      ];
    });
    vi.mocked(attendanceService.getAttendance).mockResolvedValue(
      makeAttendanceSheet({ sessionId: '9', classId: '8', classCode: 'PY101-P01' })
    );

    const sessions = await fetchTeacherScheduleSessions('2026-11-30', '2026-12-06');
    expect(sessions[0].id).toBe('6');
    expect(sessions[0].attendanceStatus).toBe('completed');
    expect(sessions[1].id).toBe('9');
    expect(sessions[1].attendanceStatus).toBe('in_progress');
  });

  it('invokes warning callback when checking unlocked attendance status fails', async () => {
    vi.mocked(attendanceService.getAttendance).mockRejectedValue(new Error('429 TOO_MANY_REQUESTS'));
    const onAttendanceLoadWarning = vi.fn();

    const sessions = await fetchTeacherScheduleSessions(
      '2026-11-30',
      '2026-12-06',
      onAttendanceLoadWarning
    );
    expect(onAttendanceLoadWarning).toHaveBeenCalledTimes(1);
    expect(sessions[0].attendanceStatus).toBe('unknown');
  });
});

describe('isAttendanceConflict', () => {
  it('returns true for 409 VERSION_CONFLICT errors', () => {
    expect(
      isAttendanceConflict({
        response: { status: 409, data: { code: 'VERSION_CONFLICT' } },
      })
    ).toBe(true);
  });

  it('returns false for non-version-conflict 409 business errors', () => {
    expect(
      isAttendanceConflict({
        response: { status: 409, data: { code: 'ATTENDANCE_LOCKED' } },
      })
    ).toBe(false);
    expect(
      isAttendanceConflict({
        response: { status: 409, data: { message: 'Buổi học đã bị khóa' } },
      })
    ).toBe(false);
  });
});

describe('notifyAttendanceError', () => {
  it('shows warning toast on VERSION_CONFLICT', () => {
    const toast = { warning: vi.fn(), error: vi.fn() };
    notifyAttendanceError(
      { response: { status: 409, data: { code: 'VERSION_CONFLICT' } } },
      toast,
      { conflictMessage: 'Conflict!', fallbackMessage: 'Fallback!' }
    );
    expect(toast.warning).toHaveBeenCalledWith('Conflict!');
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('shows error toast with server or fallback message on non-conflict errors', () => {
    const toast = { warning: vi.fn(), error: vi.fn() };
    notifyAttendanceError(
      { isAxiosError: true, response: { status: 409, data: { code: 'ATTENDANCE_LOCKED', message: 'Đã khóa' } } },
      toast,
      { conflictMessage: 'Conflict!', fallbackMessage: 'Fallback!' }
    );
    expect(toast.warning).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Đã khóa');
  });
});
