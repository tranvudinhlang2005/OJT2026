import { AlertCircle, CheckCircle, Clock, FileSpreadsheet, Send } from 'lucide-react';
import type { ClassOffering } from '@/types/classOffering';
import type { ClassResultSheet, ClassResultEntryItem } from '@/services/instructorService';
import type { ScoreDraftEntry } from '@/hooks/teacher/useTeacherGradesController';
import { DEFAULT_MIN_ATTENDANCE_PCT, DEFAULT_PASS_SCORE } from '@/constants/academic';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';

interface TeacherGradeEntryModalProps {
  activeClass: ClassOffering | null;
  resultSheet: ClassResultSheet | null;
  isLoadingSheet: boolean;
  scoresDraft: Record<string, ScoreDraftEntry>;
  isSaving: boolean;
  isSubmittingApproval: boolean;
  onClose: () => void;
  onScoreChange: (studentId: string, field: 'midtermScore' | 'finalScore', valueStr: string) => void;
  onReasonChange: (studentId: string, reason: string) => void;
  onSaveDraft: () => Promise<boolean>;
  onInitiateSubmit: (cls: ClassOffering) => Promise<void>;
}

export function TeacherGradeEntryModal({
  activeClass,
  resultSheet,
  isLoadingSheet,
  scoresDraft,
  isSaving,
  isSubmittingApproval,
  onClose,
  onScoreChange,
  onReasonChange,
  onSaveDraft,
  onInitiateSubmit,
}: TeacherGradeEntryModalProps) {
  if (!activeClass) return null;

  const gradingStatus = resultSheet?.gradingStatus ?? activeClass.gradingStatus;
  const headerMidtermWeight = Number(resultSheet?.midtermWeight ?? activeClass.midtermWeight ?? 0.3);
  const headerFinalWeight = Number(resultSheet?.finalWeight ?? activeClass.finalWeight ?? 0.7);

  return (
    <Modal
      isOpen
      onClose={onClose}
      disableClose={isSaving || isSubmittingApproval}
      maxWidth="3xl"
      title={
        <div>
          <span className="rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700">
            {activeClass.classCode}
          </span>
          <h3 className="text-lg font-bold text-slate-900 mt-1">
            Sổ điểm: {activeClass.course.name}
          </h3>
          <p className="text-xs text-slate-500">
            {activeClass.semester} • Trọng số: Giữa kỳ ({Math.round(headerMidtermWeight * 100)}%) - Cuối kỳ ({Math.round(headerFinalWeight * 100)}%)
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            Chuyên cần tối thiểu: {activeClass.minAttendancePct ?? DEFAULT_MIN_ATTENDANCE_PCT}% • Điểm đạt: {activeClass.passScore ?? DEFAULT_PASS_SCORE}
          </p>
          {gradingStatus === 'DRAFT' && resultSheet?.returnReason && (
            <div className="mt-2 flex items-start gap-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900 border border-amber-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div className="space-y-0.5">
                <p className="font-semibold text-amber-900">
                  Bảng điểm bị trả về yêu cầu chỉnh sửa
                </p>
                <p>
                  <span className="font-semibold">Lý do từ Admin:</span> {resultSheet.returnReason}
                </p>
              </div>
            </div>
          )}
          {gradingStatus === 'SUBMITTED' && (
            <div className="mt-2 flex items-center gap-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-700 border border-amber-200">
              <Clock className="h-4 w-4 shrink-0 text-amber-600" />
              <span>Bảng điểm đang chờ Ban Đào tạo xét duyệt (chế độ chỉ đọc).</span>
            </div>
          )}
          {gradingStatus === 'CONFIRMED' && (
            <div className="mt-2 flex items-center gap-2 rounded-lg bg-emerald-50 p-2 text-xs text-emerald-700 border border-emerald-200">
              <CheckCircle className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>Bảng điểm đã được phê duyệt chính thức (chế độ chỉ đọc).</span>
            </div>
          )}
        </div>
      }
      footer={
        <div className="flex w-full items-center justify-between">
          <span className="text-xs text-slate-500">
            Phiên bản sổ điểm: v{resultSheet?.version || 1}
          </span>
          <div className="flex items-center gap-2">
            {gradingStatus === 'DRAFT' && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isSaving || isSubmittingApproval}
                  onClick={onClose}
                >
                  Đóng
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isSaving}
                  onClick={onSaveDraft}
                  className="border-indigo-600 text-indigo-700 hover:bg-indigo-50"
                  leftIcon={<FileSpreadsheet className="h-4 w-4" />}
                >
                  {isSaving ? 'Đang lưu...' : 'Lưu bảng điểm'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={isSaving || isSubmittingApproval}
                  onClick={() => onInitiateSubmit(activeClass)}
                  leftIcon={<Send className="h-4 w-4" />}
                >
                  Nộp bảng điểm
                </Button>
              </>
            )}
          </div>
        </div>
      }
    >
      {isLoadingSheet ? (
        <div className="flex h-36 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
        </div>
      ) : !resultSheet || resultSheet.items.length === 0 ? (
        <p className="text-center text-slate-400 py-8">Chưa có sinh viên nào đăng ký vào lớp này.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[750px] text-left text-xs">
            <thead className="bg-slate-100 font-semibold text-slate-700 border-b border-slate-200 sticky top-0">
              <tr>
                <th className="p-2.5">MSSV</th>
                <th className="p-2.5">Họ và tên</th>
                <th className="p-2.5 text-center">Tỷ lệ CC</th>
                <th className="p-2.5 text-center w-24">Giữa kỳ</th>
                <th className="p-2.5 text-center w-24">Cuối kỳ</th>
                <th className="p-2.5 text-center">Tổng kết</th>
                <th className="p-2.5 text-center">Trạng thái</th>
                <th className="p-2.5 text-center w-40">Lý do sửa điểm</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {resultSheet.items.map((item: ClassResultEntryItem) => {
                const isLocked = gradingStatus !== 'DRAFT';
                const draft = scoresDraft[item.studentId] || {};
                const midtermVal =
                  draft.midtermScore !== undefined ? draft.midtermScore : item.midtermScore;
                const finalVal =
                  draft.finalScore !== undefined ? draft.finalScore : item.finalScore;
                const hasOldScore = item.midtermScore !== null || item.finalScore !== null;
                const isScoreChanged =
                  (draft.midtermScore !== undefined &&
                    draft.midtermScore !== item.midtermScore) ||
                  (draft.finalScore !== undefined && draft.finalScore !== item.finalScore);
                const mWeight = Number(
                  resultSheet.midtermWeight ?? activeClass.midtermWeight ?? 0.3
                );
                const fWeight = Number(
                  resultSheet.finalWeight ?? activeClass.finalWeight ?? 0.7
                );
                const computedTotal =
                  midtermVal !== null &&
                  finalVal !== null &&
                  midtermVal !== undefined &&
                  finalVal !== undefined
                    ? Number((midtermVal * mWeight + finalVal * fWeight).toFixed(2))
                    : item.totalScore;

                return (
                  <tr key={item.studentId} className="hover:bg-slate-50">
                    <td className="p-2.5 font-mono font-medium text-slate-600">
                      {item.studentCode}
                    </td>
                    <td className="p-2.5 font-semibold text-slate-900">{item.fullName}</td>
                    <td className="p-2.5 text-center font-mono text-slate-600">
                      {item.attendanceRate !== null ? `${item.attendanceRate}%` : '-'}
                    </td>
                    <td className="p-2 text-center">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="10"
                        disabled={isLocked}
                        value={midtermVal ?? ''}
                        onChange={(e) =>
                          onScoreChange(item.studentId, 'midtermScore', e.target.value)
                        }
                        className="w-16 rounded border border-slate-200 p-1 text-center font-medium focus:border-indigo-600 focus:outline-none disabled:bg-slate-100 font-mono"
                      />
                    </td>
                    <td className="p-2 text-center">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="10"
                        disabled={isLocked}
                        value={finalVal ?? ''}
                        onChange={(e) =>
                          onScoreChange(item.studentId, 'finalScore', e.target.value)
                        }
                        className="w-16 rounded border border-slate-200 p-1 text-center font-medium focus:border-indigo-600 focus:outline-none disabled:bg-slate-100 font-mono"
                      />
                    </td>
                    <td className="p-2.5 text-center font-bold text-indigo-700 font-mono">
                      {computedTotal !== null && computedTotal !== undefined
                        ? computedTotal.toFixed(2)
                        : '-'}
                    </td>
                    <td className="p-2.5 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                          item.finalStatus === 'PASSED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : item.finalStatus === 'FAILED'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {item.finalStatus}
                      </span>
                    </td>
                    <td className="p-2 text-center">
                      <input
                        type="text"
                        disabled={isLocked}
                        value={draft.reason ?? ''}
                        onChange={(e) => onReasonChange(item.studentId, e.target.value)}
                        placeholder={
                          hasOldScore && isScoreChanged ? 'Bắt buộc khi sửa...' : 'Lý do nếu có'
                        }
                        className={`w-36 rounded border p-1 text-xs focus:outline-none ${
                          hasOldScore && isScoreChanged && !draft.reason?.trim()
                            ? 'border-rose-400 bg-rose-50/50'
                            : 'border-slate-200'
                        } disabled:bg-slate-100`}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
