import { useState, useEffect } from 'react';
import { AlertTriangle, Calendar, Clock, DoorOpen } from 'lucide-react';
import type { RoomSummary, CreateSessionPayload, ClassSession } from '../../../types/classOffering';
import { formatDate } from '../../../utils/dateFormat';
import { Modal, FormErrorBanner } from '../../ui/Modal';
import { Button } from '../../ui/Button';
import { useFormSubmit } from '../../../hooks/useFormSubmit';

interface AddSessionModalProps {
  isOpen: boolean;
  classId: string;
  classCode: string;
  classMaxCapacity: number;
  startDate: string;
  endDate: string;
  rooms: RoomSummary[];
  editingSession?: ClassSession | null;
  onClose: () => void;
  onSubmit: (payload: CreateSessionPayload) => Promise<void>;
  onUpdate?: (sessionId: string, payload: Partial<CreateSessionPayload>) => Promise<void>;
}

export function AddSessionModal({
  isOpen,
  classId,
  classCode,
  classMaxCapacity,
  startDate,
  endDate,
  rooms,
  editingSession,
  onClose,
  onSubmit,
  onUpdate,
}: AddSessionModalProps) {
  const [sessionDate, setSessionDate] = useState('');
  const [startTime, setStartTime] = useState('07:30');
  const [endTime, setEndTime] = useState('11:30');
  const [roomId, setRoomId] = useState('');
  const [topic, setTopic] = useState('');
  const { isSubmitting, error, setError, reset: resetSubmit, submit } = useFormSubmit();

  useEffect(() => {
    setSessionDate(editingSession ? editingSession.sessionDate : startDate || '');
    setStartTime(editingSession ? editingSession.startTime : '07:30');
    setEndTime(editingSession ? editingSession.endTime : '11:30');
    setRoomId(editingSession ? editingSession.roomId : rooms[0]?.id || '');
    setTopic(editingSession ? editingSession.topic || '' : '');
    resetSubmit();
  }, [isOpen, editingSession, startDate, rooms, resetSubmit]);

  const handleClose = () => {
    resetSubmit();
    onClose();
  };

  if (!isOpen) return null;

  const selectedRoom = rooms.find((r) => r.id === roomId);
  const isRoomTooSmall = selectedRoom && selectedRoom.capacity < classMaxCapacity;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionDate) {
      setError('Vui lòng chọn ngày học.');
      return;
    }
    if (sessionDate < startDate || sessionDate > endDate) {
      setError(
        `Ngày học phải nằm trong khoảng thời gian diễn ra khóa học (${formatDate(startDate)} đến ${formatDate(endDate)}).`
      );
      return;
    }
    if (startTime >= endTime) {
      setError('Giờ bắt đầu phải trước giờ kết thúc buổi học.');
      return;
    }
    if (!roomId) {
      setError('Vui lòng chọn phòng học.');
      return;
    }

    const outcome = await submit(async () => {
      if (editingSession && onUpdate) {
        await onUpdate(editingSession.id, { sessionDate, startTime, endTime, roomId, topic });
      } else {
        await onSubmit({ classId, sessionDate, startTime, endTime, roomId, topic });
      }
    }, 'Lỗi khi xếp lịch buổi học');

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
        <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
          <Calendar className="h-5 w-5" />
        </div>
      }
      title={
        <h2 className="text-base font-bold text-slate-900">
          {editingSession ? 'Chỉnh sửa buổi học' : 'Xếp lịch buổi học mới'}
        </h2>
      }
      description={`Lớp học phần: ${classCode}`}
    >
      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        <FormErrorBanner error={error} />

        {isRoomTooSmall && (
          <div className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-800 border border-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
            <span>
              <strong>Cảnh báo sức chứa:</strong> Phòng {selectedRoom.code} có sức chứa{' '}
              {selectedRoom.capacity} chỗ, nhỏ hơn sĩ số tối đa của lớp ({classMaxCapacity} học viên).
            </span>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
            Ngày học <span className="text-rose-500">*</span>
          </label>
          <input
            type="date"
            required
            min={startDate}
            max={endDate}
            value={sessionDate}
            onChange={(e) => setSessionDate(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
          <p className="mt-1 text-[11px] text-slate-400">
            Khóa học diễn ra từ {formatDate(startDate)} đến {formatDate(endDate)}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Giờ bắt đầu <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Clock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Giờ kết thúc <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Clock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
            Phòng học <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <DoorOpen className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <select
              required
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              {rooms.map((r) => (
                <option key={r.id} value={r.id} disabled={!r.isActive}>
                  Phòng {r.code} ({r.capacity} chỗ) {!r.isActive ? '(Bảo trì)' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
            Chủ đề / Nội dung buổi học <span className="text-slate-400 font-normal">(Tùy chọn)</span>
          </label>
          <input
            type="text"
            placeholder="VD: Buổi 1: Giới thiệu tổng quan & Setup môi trường"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
          <Button type="button" variant="outline" size="sm" onClick={handleClose} disabled={isSubmitting}>
            Hủy bỏ
          </Button>
          <Button type="submit" size="sm" isLoading={isSubmitting}>
            {isSubmitting ? 'Đang kiểm tra & lưu...' : editingSession ? 'Lưu thay đổi' : 'Thêm buổi học'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
