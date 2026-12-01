import { useState, useEffect, useCallback } from 'react';
import { DoorOpen } from 'lucide-react';
import type { CreateRoomPayload, RoomItem, UpdateRoomPayload } from '../../../types/room';
import { Modal, FormErrorBanner } from '../../ui/Modal';
import { Button } from '../../ui/Button';
import { useFormSubmit } from '../../../hooks/useFormSubmit';

interface RoomFormModalProps {
  isOpen: boolean;
  room: RoomItem | null;
  onClose: () => void;
  onCreate: (payload: CreateRoomPayload) => Promise<void>;
  onUpdate: (id: string, payload: UpdateRoomPayload) => Promise<void>;
}

export function RoomFormModal({ isOpen, room, onClose, onCreate, onUpdate }: RoomFormModalProps) {
  const isEdit = Boolean(room);
  const [code, setCode] = useState('');
  const [capacity, setCapacity] = useState(40);
  const { isSubmitting, error, reset: resetSubmit, submit } = useFormSubmit();

  const resetForm = useCallback(() => {
    setCode('');
    setCapacity(40);
    resetSubmit();
  }, [resetSubmit]);

  useEffect(() => {
    if (!isOpen) {
      resetForm();
    } else if (room) {
      setCode(room.code);
      setCapacity(room.capacity);
      resetSubmit();
    }
  }, [isOpen, room, resetForm, resetSubmit]);

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const outcome = await submit(
      async () => {
        if (room) {
          await onUpdate(room.id, {
            code: room.code,
            capacity: Number(capacity),
          });
        } else {
          await onCreate({
            code: code.trim().toUpperCase(),
            capacity: Number(capacity),
          });
        }
      },
      room ? 'Có lỗi xảy ra khi cập nhật.' : 'Có lỗi xảy ra khi tạo phòng học.'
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
      maxWidth="md"
      headerClassName="border-b border-slate-200 bg-slate-50/80 px-6 py-4"
      bodyClassName="p-0"
      icon={
        <div className="p-2 bg-indigo-600 text-white rounded-xl shadow-xs">
          <DoorOpen className="h-5 w-5" />
        </div>
      }
      title={
        <h3 className="text-base font-bold text-slate-900">
          {isEdit ? 'Chỉnh sửa Phòng học' : 'Thêm Phòng học Mới'}
        </h3>
      }
      description={
        room ? (
          <>
            Mã phòng: <strong className="text-indigo-600">{room.code}</strong>
          </>
        ) : undefined
      }
    >
      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        <FormErrorBanner error={error} />

        {!isEdit && (
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Mã phòng học *</label>
            <input
              type="text"
              required
              placeholder="VD: A1-201, Lab-02"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Sức chứa tối đa (chỗ ngồi) *</label>
          <input
            type="number"
            min="10"
            max="500"
            required
            value={capacity}
            onChange={(e) => setCapacity(Number(e.target.value))}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
          />
        </div>

        <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
          <Button type="button" variant="outline" onClick={handleClose} disabled={isSubmitting}>
            Hủy
          </Button>
          <Button type="submit" isLoading={isSubmitting}>
            {isSubmitting ? (isEdit ? 'Đang lưu...' : 'Đang tạo...') : isEdit ? 'Lưu thay đổi' : 'Tạo phòng học'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
