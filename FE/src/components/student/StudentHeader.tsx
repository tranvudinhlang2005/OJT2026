import { useState, useRef, useEffect } from 'react';
import { NavLink, useNavigate } from 'react-router';
import {
  Award,
  Bell,
  BookOpen,
  CalendarDays,
  ChevronDown,
  GraduationCap,
  LogOut,
  User as UserIcon,
} from 'lucide-react';
import { ROUTES } from '../../routes/paths';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { studentService } from '../../services/studentService';
import { PortalHeader, type PortalNavItem } from '../common/PortalHeader';

const navItems: PortalNavItem[] = [
  {
    label: 'Lớp mở & Đăng ký',
    path: ROUTES.STUDENT.REGISTRATION,
    icon: BookOpen,
    description: 'Tra cứu lớp mở, xem lịch & Đăng ký môn',
  },
  {
    label: 'Thời khóa biểu',
    path: ROUTES.STUDENT.SCHEDULE,
    icon: CalendarDays,
    description: 'Lịch học cá nhân theo tuần & danh sách',
  },
  {
    label: 'Kết quả học tập',
    path: ROUTES.STUDENT.GRADES,
    icon: Award,
    description: 'Bảng điểm & Kết quả học tập (Hệ 10)',
  },
];

export function StudentHeader() {
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [studentCode, setStudentCode] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    studentService
      .getMyProfile()
      .then((p) => {
        if (p?.studentCode) setStudentCode(p.studentCode);
      })
      .catch(() => null);
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setProfileDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = async () => {
    await logout();
    toast.info('Đã đăng xuất khỏi tài khoản Sinh viên');
    navigate(ROUTES.AUTH.LOGIN);
  };

  return (
    <PortalHeader
      portalTitle="Student Portal"
      roleBadge="Sinh viên"
      subtitle="Cổng thông tin & Dịch vụ đào tạo sinh viên"
      brandIcon={<GraduationCap className="h-5 w-5" />}
      accent="blue"
      navItems={navItems}
      mobileMenuLabel="Mở menu"
      rightContent={
        <>
          <button
            type="button"
            className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition"
            title="Thông báo"
            onClick={() => toast.info('Chưa có thông báo học vụ mới')}
          >
            <Bell className="h-5 w-5" />
            <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-blue-600 ring-2 ring-white" />
          </button>

          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setProfileDropdownOpen((prev) => !prev)}
              className="flex items-center gap-2 rounded-lg p-1.5 hover:bg-slate-100 transition focus:outline-hidden"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-blue-700 font-semibold text-xs border border-blue-200">
                SV
              </div>
              <div className="hidden text-left sm:block">
                <p className="text-xs font-semibold text-slate-800 leading-tight">
                  {user?.name || 'Học viên'}
                </p>
                {studentCode && (
                  <p className="text-[11px] text-slate-500 font-mono">MSSV: {studentCode}</p>
                )}
              </div>
              <ChevronDown className="hidden sm:block h-3.5 w-3.5 text-slate-400" />
            </button>

            {profileDropdownOpen && (
              <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg z-50">
                <div className="border-b border-slate-100 px-4 py-2 sm:hidden">
                  <p className="text-xs font-semibold text-slate-800">{user?.name || 'Học viên'}</p>
                  {studentCode && <p className="text-[11px] text-slate-500 font-mono">{studentCode}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setProfileDropdownOpen(false);
                    navigate(ROUTES.STUDENT.PROFILE);
                  }}
                  className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 transition"
                >
                  <UserIcon className="h-4 w-4 text-slate-400" />
                  <span>Hồ sơ sinh viên</span>
                </button>
                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-rose-600 hover:bg-rose-50 transition"
                >
                  <LogOut className="h-4 w-4 text-rose-500" />
                  <span>Đăng xuất</span>
                </button>
              </div>
            )}
          </div>
        </>
      }
      mobileFooterExtra={
        <div className="border-t border-slate-100 pt-2 mt-2">
          <NavLink
            to={ROUTES.STUDENT.PROFILE}
            className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <UserIcon className="h-5 w-5 text-slate-400" />
            <span>Hồ sơ sinh viên</span>
          </NavLink>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-rose-600 hover:bg-rose-50"
          >
            <LogOut className="h-5 w-5 text-rose-500" />
            <span>Đăng xuất</span>
          </button>
        </div>
      }
    />
  );
}
