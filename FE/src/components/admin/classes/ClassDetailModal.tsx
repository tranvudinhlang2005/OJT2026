import { useState, useEffect, useCallback } from 'react';
import { Calendar, FileText, GraduationCap, Users } from 'lucide-react';
import type {
  ClassOffering,
  ClassSession,
  RoomSummary,
  CreateSessionPayload,
} from '@/types/classOffering';
import { classService } from '@/services/classService';
import { AddSessionModal } from './AddSessionModal';
import { UnlockAttendanceModal } from './UnlockAttendanceModal';
import { ClassOverviewTab } from './detail/ClassOverviewTab';
import { ClassSessionsTab } from './detail/ClassSessionsTab';
import { ClassRosterTab, type StudentRosterItem } from './detail/ClassRosterTab';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { formatDateTime } from '@/utils/dateFormat';
import { getApiErrorMessage } from '@/services/axiosClient';
import { Modal, FormErrorBanner } from '@/components/ui/Modal';

export interface ClassDetailModalProps {
  isOpen: boolean;
  classOffering: ClassOffering | null;
  rooms: RoomSummary[];
  onClose: () => void;
  onClassUpdated: () => void;
}

const statusLabelMap: Record<ClassOffering['status'], string> = {
  DRAFT: 'Bản nháp',
  OPEN: 'Đang mở đăng ký',
  IN_PROGRESS: 'Đang diễn ra',
  CLOSED: 'Đã hoàn thành',
  CANCELLED: 'Đã hủy',
};

export function ClassDetailModal({
  isOpen,
  classOffering,
  rooms,
  onClose,
  onClassUpdated,
}: ClassDetailModalProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const canManage = user?.role === 'TRAINING_ADMIN';

  const [activeTab, setActiveTab] = useState<'overview' | 'sessions' | 'roster'>('sessions');
  const [sessions, setSessions] = useState<ClassSession[]>([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState(false);
  const [isAddSessionModalOpen, setIsAddSessionModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<ClassSession | null>(null);
  const [unlockingSession, setUnlockingSession] = useState<ClassSession | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [students, setStudents] = useState<StudentRosterItem[]>([]);
  const [isLoadingStudents, setIsLoadingStudents] = useState(false);

  const classOfferingId = classOffering?.id;

  const loadSessions = useCallback(async () => {
    if (!classOfferingId) return;
    try {
      setIsLoadingSessions(true);
      const data = await classService.getSessions(classOfferingId);
      setSessions(data);
    } catch {
      setActionError('Không thể tải danh sách buổi học.');
    } finally {
      setIsLoadingSessions(false);
    }
  }, [classOfferingId]);

  const loadStudents = useCallback(async () => {
    if (!classOfferingId || !canManage) return;
    try {
      setIsLoadingStudents(true);
      const data = await classService.getClassStudents(classOfferingId);
      setStudents(data);
    } catch {
      setActionError('Không thể tải danh sách học viên.');
    } finally {
      setIsLoadingStudents(false);
    }
  }, [classOfferingId, canManage]);

  useEffect(() => {
    if (classOfferingId && isOpen) {
      loadSessions();
      if (canManage) {
        loadStudents();
      }
      setActionError(null);
    }
  }, [classOfferingId, isOpen, canManage, loadSessions, loadStudents]);

  if (!isOpen || !classOffering) return null;

  const handleCreateSession = async (payload: CreateSessionPayload) => {
    await classService.createSession(payload);
    await loadSessions();
    onClassUpdated();
  };

  const handleUpdateSession = async (sessionId: string, payload: Partial<CreateSessionPayload>) => {
    await classService.updateSession(sessionId, payload);
    await loadSessions();
    onClassUpdated();
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (!confirm('Bạn có chắc chắn muốn xóa buổi học này?')) return;
    try {
      await classService.deleteSession(sessionId);
      await loadSessions();
      onClassUpdated();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Lỗi khi xóa buổi học'));
    }
  };

  const handleUnlockAttendance = async (sessionId: string, reason: string) => {
    try {
      await classService.unlockSessionAttendance(sessionId, reason);
      toast.success('Đã mở khóa điểm danh thành công.');
      await loadSessions();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Lỗi khi mở khóa điểm danh'));
    }
  };

  const canEditSessions = canManage && classOffering.status === 'DRAFT';

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        maxWidth="4xl"
        headerClassName="border-b border-slate-200 bg-slate-50/80 px-6 py-4"
        bodyClassName="flex-1 flex flex-col overflow-hidden p-0"
        icon={
          <div className="p-2.5 bg-indigo-600 text-white rounded-xl shadow-xs">
            <GraduationCap className="h-6 w-6" />
          </div>
        }
        title={
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-slate-900">{classOffering.classCode}</h2>
            <span className="text-xs bg-indigo-100 text-indigo-700 font-semibold px-2 py-0.5 rounded">
              {statusLabelMap[classOffering.status]}
            </span>
          </div>
        }
        description={`${classOffering.course.name} (${classOffering.course.code}) • ${classOffering.semester}`}
        footer={
          <div className="w-full text-left">
            <span className="text-xs text-slate-400">
              Cập nhật lần cuối: {formatDateTime(classOffering.updatedAt)}
            </span>
          </div>
        }
      >
        <div className="flex items-center gap-6 border-b border-slate-200 px-6 bg-white text-sm">
          <button
            type="button"
            onClick={() => setActiveTab('sessions')}
            className={`flex items-center gap-2 py-3.5 border-b-2 font-medium transition cursor-pointer ${
              activeTab === 'sessions'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Calendar className="h-4 w-4" />
            <span>Thời khóa biểu & Buổi học ({sessions.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`flex items-center gap-2 py-3.5 border-b-2 font-medium transition cursor-pointer ${
              activeTab === 'overview'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileText className="h-4 w-4" />
            <span>Thông tin chung & Trọng số</span>
          </button>

          {canManage && (
            <button
              type="button"
              onClick={() => setActiveTab('roster')}
              className={`flex items-center gap-2 py-3.5 border-b-2 font-medium transition cursor-pointer ${
                activeTab === 'roster'
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Users className="h-4 w-4" />
              <span>
                Học viên đăng ký ({classOffering.enrolledCount} / {classOffering.maxCapacity})
              </span>
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-6 bg-slate-50/50 space-y-4">
          <FormErrorBanner error={actionError} />

          {activeTab === 'sessions' && (
            <ClassSessionsTab
              sessions={sessions}
              isLoading={isLoadingSessions}
              canEditSessions={canEditSessions}
              canManage={canManage}
              onAddSession={() => {
                setEditingSession(null);
                setIsAddSessionModalOpen(true);
              }}
              onEditSession={(sess) => {
                setEditingSession(sess);
                setIsAddSessionModalOpen(true);
              }}
              onDeleteSession={handleDeleteSession}
              onUnlockAttendance={(sess) => setUnlockingSession(sess)}
            />
          )}

          {activeTab === 'overview' && <ClassOverviewTab classOffering={classOffering} />}

          {activeTab === 'roster' && (
            <ClassRosterTab
              students={students}
              isLoading={isLoadingStudents}
              enrolledCount={classOffering.enrolledCount}
              maxCapacity={classOffering.maxCapacity}
            />
          )}
        </div>
      </Modal>

      <AddSessionModal
        isOpen={isAddSessionModalOpen}
        classId={classOffering.id}
        classCode={classOffering.classCode}
        classMaxCapacity={classOffering.maxCapacity}
        startDate={classOffering.startDate}
        endDate={classOffering.endDate}
        rooms={rooms}
        editingSession={editingSession}
        onClose={() => setIsAddSessionModalOpen(false)}
        onSubmit={handleCreateSession}
        onUpdate={handleUpdateSession}
      />

      <UnlockAttendanceModal
        isOpen={!!unlockingSession}
        session={unlockingSession}
        onClose={() => setUnlockingSession(null)}
        onConfirm={handleUnlockAttendance}
      />
    </>
  );
}
