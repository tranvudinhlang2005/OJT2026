export type AttendanceStatus = 'present' | 'late' | 'absent';

export interface StudentAttendanceRecord {
  id: string;
  name: string;
  code: string;
  status: AttendanceStatus;
  remarks?: string;
}

export interface TeachingSession {
  id: string;
  classCode: string;
  className: string;
  subject: string;
  room: string;
  date: string;
  startTime: string;
  time: string;
  sessionIndex: number;
  totalSessions: number;
  attendanceStatus: 'completed' | 'pending' | 'in_progress' | 'unknown';
  studentsCount?: number;
  topic?: string;
  attendanceLocked?: boolean;
  lockedAt?: string | null;
}

export function matchesSessionSlot(
  session: Pick<TeachingSession, 'classCode' | 'date' | 'startTime'>,
  target: { classCode?: string; date?: string; startTime?: string }
): boolean {
  if (!target.classCode || !target.date || !target.startTime) {
    return false;
  }
  return (
    session.classCode.trim().toLowerCase() === target.classCode.trim().toLowerCase() &&
    session.date === target.date &&
    session.startTime.slice(0, 5) === target.startTime.slice(0, 5)
  );
}

export interface ScheduleState {
  sessions: TeachingSession[];
  selectedSession: TeachingSession | null;
  students: StudentAttendanceRecord[];
  isModalOpen: boolean;
}

export type ScheduleAction =
  | { type: 'OPEN_ATTENDANCE_MODAL'; payload: TeachingSession }
  | { type: 'CLOSE_ATTENDANCE_MODAL' }
  | { type: 'SET_STUDENT_STATUS'; payload: { studentId: string; status: AttendanceStatus } }
  | { type: 'SET_STUDENT_REMARKS'; payload: { studentId: string; remarks: string } }
  | { type: 'MARK_ALL_PRESENT' }
  | {
      type: 'SAVE_ATTENDANCE';
      payload: {
        sessionId: string;
        attendanceLocked?: boolean;
        lockedAt?: string | null;
      };
    }
  | {
      type: 'LOCK_ATTENDANCE';
      payload: {
        sessionId: string;
        lockedAt: string | null;
      };
    }
  | { type: 'UPDATE_SESSION'; payload: { targetId: string; updatedSession: Partial<TeachingSession> } }
  | { type: 'SET_STUDENTS'; payload: StudentAttendanceRecord[] }
  | { type: 'SET_SESSIONS'; payload: TeachingSession[] };

type AttendanceUpdatePayload = {
  sessionId: string;
  attendanceLocked?: boolean;
  lockedAt?: string | null;
};

function applySavedAttendance(
  session: TeachingSession,
  payload: AttendanceUpdatePayload
): TeachingSession {
  return {
    ...session,
    id: payload.sessionId || session.id,
    attendanceStatus: 'completed',
    attendanceLocked: payload.attendanceLocked ?? session.attendanceLocked ?? false,
    lockedAt: payload.lockedAt !== undefined ? payload.lockedAt : session.lockedAt,
  };
}

function updateMatchingSessions(
  state: ScheduleState,
  payload: AttendanceUpdatePayload
): TeachingSession[] {
  return state.sessions.map((session) => {
    const isTarget =
      session.id === payload.sessionId ||
      (state.selectedSession !== null &&
        (session.id === state.selectedSession.id ||
          matchesSessionSlot(session, state.selectedSession)));

    return isTarget ? applySavedAttendance(session, payload) : session;
  });
}

export const initialScheduleState: ScheduleState = {
  sessions: [],
  selectedSession: null,
  students: [],
  isModalOpen: false,
};

export function scheduleReducer(state: ScheduleState, action: ScheduleAction): ScheduleState {
  switch (action.type) {
    case 'OPEN_ATTENDANCE_MODAL':
      return {
        ...state,
        selectedSession: action.payload,
        isModalOpen: true,
      };

    case 'CLOSE_ATTENDANCE_MODAL':
      return {
        ...state,
        isModalOpen: false,
        selectedSession: null,
      };

    case 'SET_STUDENT_STATUS':
      return {
        ...state,
        students: state.students.map((student) =>
          student.id === action.payload.studentId
            ? { ...student, status: action.payload.status }
            : student
        ),
      };

    case 'SET_STUDENT_REMARKS':
      return {
        ...state,
        students: state.students.map((student) =>
          student.id === action.payload.studentId
            ? { ...student, remarks: action.payload.remarks }
            : student
        ),
      };

    case 'MARK_ALL_PRESENT':
      return {
        ...state,
        students: state.students.map((student) => ({
          ...student,
          status: 'present',
        })),
      };

    case 'SAVE_ATTENDANCE':
      return {
        ...state,
        sessions: updateMatchingSessions(state, action.payload),
        isModalOpen: false,
      };

    case 'LOCK_ATTENDANCE': {
      const lockPayload: AttendanceUpdatePayload = {
        sessionId: action.payload.sessionId,
        attendanceLocked: true,
        lockedAt: action.payload.lockedAt,
      };
      return {
        ...state,
        sessions: updateMatchingSessions(state, lockPayload),
        selectedSession: state.selectedSession
          ? applySavedAttendance(state.selectedSession, lockPayload)
          : state.selectedSession,
      };
    }

    case 'UPDATE_SESSION':
      return {
        ...state,
        sessions: state.sessions.map((session) => {
          const isTarget =
            session.id === action.payload.targetId ||
            matchesSessionSlot(session, action.payload.updatedSession);

          if (isTarget) {
            return {
              ...session,
              ...action.payload.updatedSession,
            };
          }
          return session;
        }),
      };

    case 'SET_STUDENTS':
      return {
        ...state,
        students: action.payload,
      };

    case 'SET_SESSIONS':
      return {
        ...state,
        sessions: action.payload,
      };

    default:
      return state;
  }
}

