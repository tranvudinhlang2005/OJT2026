import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { instructorService } from '@/services/instructorService';
import { classService } from '@/services/classService';
import { scheduleService, type ScheduleItem } from '@/services/scheduleService';
import type { ClassSession } from '@/types/classOffering';
import {
  attendanceService,
  hasSavedAttendanceMarks,
  type AttendanceMark,
} from '@/services/attendanceService';
import { getApiErrorMessage } from '@/services/axiosClient';
import { queryKeys } from '@/queries/queryKeys';
import { useToast } from '@/contexts/ToastContext';
import type { TeachingSession } from '@/reducers/attendanceReducer';

export function useTeacherClasses() {
  const { toast } = useToast();

  const query = useQuery({
    queryKey: queryKeys.teacher.classes(),
    queryFn: () => instructorService.getMyClasses(),
  });

  useEffect(() => {
    if (query.error) {
      toast.error(getApiErrorMessage(query.error, 'Không thể tải danh sách lớp giảng dạy từ hệ thống.'));
    }
  }, [query.error, toast]);

  return query;
}

export function useClassRoster(classId: string | null) {
  const { toast } = useToast();

  const query = useQuery({
    queryKey: queryKeys.classes.roster(classId ?? ''),
    queryFn: async () => {
      if (!classId) return [];
      return classService.getClassStudents(classId);
    },
    enabled: !!classId,
  });

  useEffect(() => {
    if (query.error) {
      toast.error(getApiErrorMessage(query.error, 'Không thể tải danh sách sinh viên của lớp.'));
    }
  }, [query.error, toast]);

  return query;
}

export function useClassSessions(classId: string | null) {
  const { toast } = useToast();

  const query = useQuery({
    queryKey: queryKeys.classes.sessions(classId ?? ''),
    queryFn: async () => {
      if (!classId) return [];
      const sess = await classService.getSessions(classId);
      return Array.isArray(sess) ? sess : [];
    },
    enabled: !!classId,
  });

  useEffect(() => {
    if (query.error) {
      toast.error(getApiErrorMessage(query.error, 'Không thể tải danh sách buổi học của lớp.'));
    }
  }, [query.error, toast]);

  return query;
}

function mapScheduleItemsToSessions(items: ScheduleItem[]): TeachingSession[] {
  return items.map((it, idx) => ({
    id: it.id || String(idx + 1),
    classCode: it.classCode.trim(),
    className: it.classCode,
    subject: it.courseName,
    room: it.roomCode,
    date: it.sessionDate,
    startTime: it.startTime.slice(0, 5),
    time: `${it.startTime} - ${it.endTime}`,
    sessionIndex: idx + 1,
    totalSessions: items.length,
    attendanceStatus: it.attendanceLocked ? 'completed' : 'in_progress',
    topic: it.topic,
    attendanceLocked: Boolean(it.attendanceLocked),
  }));
}

async function fetchClassSessionsByClassCode(
  sessions: TeachingSession[]
): Promise<{ classIdByCode: Map<string, string>; allSessions: ClassSession[] }> {
  const uniqueCodes = Array.from(new Set(sessions.map((s) => s.classCode)));
  const classEntries = await Promise.all(
    uniqueCodes.map(async (code) => {
      const classes = await classService.getClasses({ keyword: code });
      const found = classes.find((c) => c.classCode.toLowerCase() === code.toLowerCase());
      return found ? ([code.toLowerCase(), found.id] as const) : null;
    })
  );

  const classIdByCode = new Map<string, string>();
  const uniqueClassIds = new Set<string>();
  for (const entry of classEntries) {
    if (entry) {
      classIdByCode.set(entry[0], entry[1]);
      uniqueClassIds.add(entry[1]);
    }
  }

  const allSessions = (
    await Promise.all(Array.from(uniqueClassIds).map((id) => classService.getSessions(id)))
  ).flat();

  return { classIdByCode, allSessions };
}

async function hydrateSessionAttendance(
  session: TeachingSession,
  matched: ClassSession
): Promise<{ session: TeachingSession; loadFailed: boolean }> {
  const isLocked = Boolean(matched.attendanceLocked);
  if (isLocked) {
    return {
      session: {
        ...session,
        id: matched.id,
        attendanceLocked: true,
        attendanceStatus: 'completed',
      },
      loadFailed: false,
    };
  }

  try {
    const sheet = await attendanceService.getAttendance(matched.id);
    return {
      session: {
        ...session,
        id: matched.id,
        attendanceLocked: false,
        attendanceStatus: hasSavedAttendanceMarks(sheet) ? 'completed' : 'in_progress',
      },
      loadFailed: false,
    };
  } catch {
    return {
      session: {
        ...session,
        id: matched.id,
        attendanceLocked: false,
        attendanceStatus: 'unknown',
      },
      loadFailed: true,
    };
  }
}

export async function fetchTeacherScheduleSessions(
  from?: string,
  to?: string,
  onAttendanceLoadWarning?: () => void
): Promise<TeachingSession[]> {
  const items = await scheduleService.getMySchedule(from, to);
  const mapped = mapScheduleItemsToSessions(items);

  try {
    const { classIdByCode, allSessions } = await fetchClassSessionsByClassCode(mapped);
    if (allSessions.length === 0) {
      return mapped;
    }

    const hydrated = await Promise.all(
      mapped.map(async (sess) => {
        const targetClassId = classIdByCode.get(sess.classCode.toLowerCase());
        const matched = targetClassId
          ? allSessions.find(
              (s) =>
                String(s.classId) === String(targetClassId) &&
                s.sessionDate === sess.date &&
                s.startTime.slice(0, 5) === sess.startTime
            )
          : undefined;
        if (!matched) {
          return { session: sess, loadFailed: false };
        }
        return hydrateSessionAttendance(sess, matched);
      })
    );

    if (hydrated.some((entry) => entry.loadFailed)) {
      onAttendanceLoadWarning?.();
    }
    return hydrated.map((entry) => entry.session);
  } catch {
    onAttendanceLoadWarning?.();
  }

  return mapped;
}

export function useTeacherScheduleQuery(from?: string, to?: string) {
  const { toast } = useToast();

  const query = useQuery({
    queryKey: queryKeys.teacher.schedule(from, to),
    queryFn: (): Promise<TeachingSession[]> =>
      fetchTeacherScheduleSessions(from, to, () => {
        toast.warning('Không thể kiểm tra đầy đủ trạng thái điểm danh của một số buổi học.');
      }),
  });

  useEffect(() => {
    if (query.error) {
      toast.error(getApiErrorMessage(query.error, 'Không thể tải lịch giảng dạy từ hệ thống.'));
    }
  }, [query.error, toast]);

  return query;
}

export function useSessionAttendance(sessionId: string | null) {
  const { toast } = useToast();

  const query = useQuery({
    queryKey: queryKeys.teacher.sessionAttendance(sessionId ?? ''),
    queryFn: async () => {
      if (!sessionId) return null;
      return attendanceService.getAttendance(sessionId);
    },
    enabled: !!sessionId,
  });

  useEffect(() => {
    if (query.error) {
      toast.error(getApiErrorMessage(query.error, 'Không thể tải bảng điểm danh buổi học.'));
    }
  }, [query.error, toast]);

  return query;
}

export function isAttendanceConflict(err: unknown): boolean {
  const axiosErr = err as { response?: { status?: number; data?: { code?: string } } };
  return axiosErr.response?.data?.code === 'VERSION_CONFLICT';
}

export function notifyAttendanceError(
  err: unknown,
  toast: { warning: (msg: string) => void; error: (msg: string) => void },
  options: { conflictMessage: string; fallbackMessage: string }
): void {
  if (isAttendanceConflict(err)) {
    toast.warning(options.conflictMessage);
    return;
  }
  toast.error(getApiErrorMessage(err, options.fallbackMessage));
}

export function useAttendanceMutations(classId: string | null, sessionId: string | null) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const saveMutation = useMutation({
    mutationFn: async ({
      version,
      items,
    }: {
      version: number;
      items: Array<{ studentId: number; status: AttendanceMark; remarks?: string }>;
    }) => {
      if (!sessionId) throw new Error('Không có mã buổi học');
      return await attendanceService.updateAttendance(sessionId, version, items);
    },
    onSuccess: () => {
      toast.success('Đã lưu điểm danh buổi học thành công!');
      if (sessionId) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.teacher.sessionAttendance(sessionId),
        });
      }
      queryClient.invalidateQueries({ queryKey: ['teacher', 'schedule'] });
    },
    onError: (err) => {
      notifyAttendanceError(err, toast, {
        conflictMessage:
          'Dữ liệu điểm danh vừa được cập nhật từ phiên khác. Vui lòng tải lại trang để cập nhật dữ liệu mới nhất.',
        fallbackMessage: 'Không thể lưu bảng điểm danh.',
      });
    },
  });

  const lockMutation = useMutation({
    mutationFn: async () => {
      if (!sessionId) throw new Error('Không có mã buổi học');
      return await attendanceService.lockAttendance(sessionId);
    },
    onSuccess: () => {
      toast.success('Đã khóa điểm danh buổi học thành công!');
      if (sessionId) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.teacher.sessionAttendance(sessionId),
        });
      }
      if (classId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.classes.sessions(classId) });
      }
      queryClient.invalidateQueries({ queryKey: ['teacher', 'schedule'] });
    },
    onError: (err) => {
      notifyAttendanceError(err, toast, {
        conflictMessage:
          'Dữ liệu điểm danh vừa được cập nhật từ phiên khác. Vui lòng tải lại trang trước khi khóa.',
        fallbackMessage: 'Không thể khóa điểm danh buổi học.',
      });
    },
  });

  return {
    saveAttendance: saveMutation.mutateAsync,
    isSaving: saveMutation.isPending,
    lockAttendance: lockMutation.mutateAsync,
    isLocking: lockMutation.isPending,
  };
}

export function useTeacherClassResultsQuery(classId: string | null) {
  return useQuery({
    queryKey: queryKeys.teacher.classResults(classId ?? ''),
    queryFn: () => instructorService.getClassResults(classId!),
    enabled: Boolean(classId),
  });
}

export function useTeacherGradeMutations() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const saveDraftMutation = useMutation({
    mutationFn: ({
      classId,
      version,
      items,
    }: {
      classId: string;
      version: number;
      items: Array<{
        studentId: string | number;
        midtermScore?: number | null;
        finalScore?: number | null;
        reason?: string;
      }>;
    }) => instructorService.updateResults(classId, version, items),
    onSuccess: (_data, vars) => {
      toast.success('Đã lưu bảng điểm thành công!');
      queryClient.invalidateQueries({ queryKey: queryKeys.teacher.classResults(vars.classId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.teacher.classes() });
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Có lỗi khi lưu bảng điểm.'));
    },
  });

  const submitMutation = useMutation({
    mutationFn: ({ classId }: { classId: string; classCode: string }) =>
      instructorService.submitResults(classId),
    onSuccess: (_data, vars) => {
      toast.success(
        `Đã nộp bảng điểm lớp [${vars.classCode}] lên Phòng Đào tạo xét duyệt!`
      );
      queryClient.invalidateQueries({ queryKey: queryKeys.teacher.classResults(vars.classId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.teacher.classes() });
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Không thể nộp bảng điểm.'));
    },
  });

  return {
    saveDraftResults: saveDraftMutation.mutateAsync,
    isSavingDraft: saveDraftMutation.isPending,
    submitClassResults: submitMutation.mutateAsync,
    isSubmittingApproval: submitMutation.isPending,
  };
}
