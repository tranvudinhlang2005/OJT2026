import { useNavigate } from 'react-router';
import { BookOpen, CalendarDays, ClipboardCheck, GraduationCap, LogOut } from 'lucide-react';
import { ROUTES } from '../../routes/paths';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { PortalHeader, type PortalNavItem } from '../common/PortalHeader';

const navItems: PortalNavItem[] = [
  {
    label: 'Lịch giảng dạy',
    path: ROUTES.TEACHER.SCHEDULE,
    icon: CalendarDays,
  },
  {
    label: 'Lớp học phụ trách',
    path: ROUTES.TEACHER.CLASSES,
    icon: GraduationCap,
  },
  {
    label: 'Quản lý kết quả',
    path: ROUTES.TEACHER.GRADES,
    icon: ClipboardCheck,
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
      brandIcon={<BookOpen className="h-5 w-5" />}
      accent="indigo"
      navItems={navItems}
      rightContent={
        <>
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
