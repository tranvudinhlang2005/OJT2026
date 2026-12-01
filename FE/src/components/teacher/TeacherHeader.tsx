import { useNavigate } from 'react-router';
import { Bell, BookOpen, CalendarDays, ClipboardCheck, GraduationCap, LogOut } from 'lucide-react';
import { ROUTES } from '../../routes/paths';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { PortalHeader, type PortalNavItem } from '../common/PortalHeader';

const navItems: PortalNavItem[] = [
  {
    label: 'Lịch giảng dạy',
    path: ROUTES.TEACHER.SCHEDULE,
    icon: CalendarDays,
    description: 'Thời khóa biểu & Điểm danh ca học',
  },
  {
    label: 'Lớp học phụ trách',
    path: ROUTES.TEACHER.CLASSES,
    icon: GraduationCap,
    description: 'Danh sách lớp & Học viên',
  },
  {
    label: 'Quản lý kết quả',
    path: ROUTES.TEACHER.GRADES,
    icon: ClipboardCheck,
    description: 'Sổ điểm & Nộp duyệt',
  },
];

export function TeacherHeader() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const handleLogout = async () => {
    await logout();
    toast.info('Đã đăng xuất khỏi tài khoản Giảng viên');
    navigate(ROUTES.AUTH.LOGIN);
  };

  return (
    <PortalHeader
      portalTitle="Teacher Portal"
      roleBadge="Giảng viên"
      subtitle="Hệ thống quản lý giảng dạy & học vụ"
      brandIcon={<BookOpen className="h-5 w-5" />}
      accent="indigo"
      navItems={navItems}
      rightContent={
        <>
          <button
            type="button"
            title="Thông báo"
            className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition"
          >
            <Bell className="h-5 w-5" />
            <span className="absolute right-1.5 top-1.5 flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-indigo-600" />
            </span>
          </button>

          <div className="hidden sm:flex items-center gap-3 pl-2 border-l border-slate-200">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white shadow-xs">
              GV
            </div>
            <div className="text-left text-xs">
              <p className="font-semibold text-slate-800">{user?.name || 'Giảng viên'}</p>
              {user?.email && <p className="text-slate-400">{user.email}</p>}
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            title="Đăng xuất"
            className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
          >
            <LogOut className="h-5 w-5" />
          </button>
        </>
      }
      mobileHeaderExtra={
        <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">
            GV
          </div>
          <div className="text-xs">
            <p className="font-semibold text-slate-800">{user?.name || 'Giảng viên'}</p>
            <p className="text-slate-400">{user?.email ? `${user.email} • ` : ''}Giảng viên</p>
          </div>
        </div>
      }
    />
  );
}
