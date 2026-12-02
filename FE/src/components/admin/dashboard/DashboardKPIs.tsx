import { Users, TrendingUp, Award, BookOpen, UserCheck } from 'lucide-react';
import type { DashboardSummary, DashboardClassItem } from '../../../types/dashboard';
import { formatPercentage, formatRatioPct } from '../../../utils/formatPct';

interface DashboardKPIsProps {
  summary: DashboardSummary;
  classes?: DashboardClassItem[];
}

export function DashboardKPIs({ summary }: DashboardKPIsProps) {
  const fillRatePct = formatRatioPct(summary.fillRate);
  const completionRatePct = formatRatioPct(summary.completionRate);
  const attendanceRatePct = formatPercentage(summary.averageAttendanceRate);

  const activeClassesCount =
    (summary.classCountsByStatus.OPEN || 0) +
    (summary.classCountsByStatus.IN_PROGRESS || 0);

  const activeClassesPct =
    summary.totalClasses > 0
      ? Math.round((activeClassesCount / summary.totalClasses) * 100)
      : 0;

  const avgEnrollment =
    summary.totalClasses > 0
      ? (summary.totalEnrollments / summary.totalClasses).toFixed(1)
      : '0';

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 items-stretch">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:shadow-md">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Tỷ lệ lấp đầy
            </p>
            <p className="mt-2 text-3xl font-extrabold tracking-tight text-indigo-600">
              {fillRatePct !== null ? `${fillRatePct}%` : 'N/A'}
            </p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <TrendingUp className="h-6 w-6" />
          </div>
        </div>
        <div className="mt-3">
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-indigo-600 transition-all duration-500"
              style={{
                width: `${Math.min(Number(fillRatePct ?? 0), 100)}%`,
              }}
            ></div>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            Lớp mở & đang học
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:shadow-md">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Đang vận hành
            </p>
            <p className="mt-2 text-3xl font-extrabold tracking-tight text-emerald-600">
              {activeClassesCount}{' '}
              <span className="text-sm font-semibold text-slate-500">lớp</span>
            </p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <BookOpen className="h-6 w-6" />
          </div>
        </div>
        <div className="mt-3">
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-500"
              style={{ width: `${activeClassesPct}%` }}
            ></div>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            {summary.classCountsByStatus.OPEN || 0} mở ĐK •{' '}
            {summary.classCountsByStatus.IN_PROGRESS || 0} đang học
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:shadow-md">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Tổng ghi danh
            </p>
            <p className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">
              {summary.totalEnrollments.toLocaleString('vi-VN')}
            </p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-50 text-purple-600">
            <Users className="h-6 w-6" />
          </div>
        </div>
        <div className="mt-3">
          <p className="text-xs font-medium text-purple-700">
            TB {avgEnrollment} SV / lớp
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Tổng sinh viên ghi danh
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:shadow-md">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Tỷ lệ chuyên cần
            </p>
            <p className="mt-2 text-3xl font-extrabold tracking-tight text-amber-600">
              {attendanceRatePct !== null ? `${attendanceRatePct}%` : 'N/A'}
            </p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <UserCheck className="h-6 w-6" />
          </div>
        </div>
        <div className="mt-3">
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-amber-500 transition-all duration-500"
              style={{ width: `${Math.min(Number(attendanceRatePct || 0), 100)}%` }}
            ></div>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            Toàn bộ các buổi điểm danh
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:shadow-md">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Tỷ lệ đạt (Pass)
            </p>
            <p className="mt-2 text-3xl font-extrabold tracking-tight text-blue-600">
              {completionRatePct !== null ? `${completionRatePct}%` : 'N/A'}
            </p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Award className="h-6 w-6" />
          </div>
        </div>
        <div className="mt-3">
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-blue-500 transition-all duration-500"
              style={{ width: `${Math.min(Number(completionRatePct ?? 0), 100)}%` }}
            ></div>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            {completionRatePct !== null ? 'Lớp đã chốt kết quả' : 'Chưa có dữ liệu'}
          </p>
        </div>
      </div>
    </div>
  );
}
