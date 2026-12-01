import React, { useState } from 'react';
import { Edit, Info, Save, UserPlus } from 'lucide-react';
import type {
  CreatableUserRole,
  CreateUserPayload,
  ManagedUser,
  StudentStatus,
  UpdateUserPayload,
} from '../../../types/user';
import { getApiErrorDetails } from '../../../services/axiosClient';
import { validateCreateUserInput } from '../../../utils/validation';
import { getTodayVietnamIsoDate } from '../../../utils/dateFormat';
import { Modal, FormErrorBanner } from '../../ui/Modal';
import { Button } from '../../ui/Button';
import { useFormSubmit } from '../../../hooks/useFormSubmit';

interface UserFormModalProps {
  isOpen: boolean;
  user: ManagedUser | null;
  onClose: () => void;
  onCreate: (payload: CreateUserPayload) => Promise<void>;
  onUpdate: (id: string, payload: UpdateUserPayload) => Promise<void>;
}

function inputClass(hasError?: boolean, extra = ''): string {
  return `w-full rounded-lg border p-2 text-sm text-slate-800 focus:outline-none focus:ring-1 ${extra} ${
    hasError
      ? 'border-rose-400 bg-rose-50/30 text-rose-900 focus:border-rose-500 focus:ring-rose-500'
      : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-500'
  }`;
}

export const UserFormModal: React.FC<UserFormModalProps> = ({
  isOpen,
  user,
  onClose,
  onCreate,
  onUpdate,
}) => {
  if (!isOpen) return null;

  return (
    <UserFormModalContent
      key={user ? `edit-${user.id}` : 'create'}
      user={user}
      onClose={onClose}
      onCreate={onCreate}
      onUpdate={onUpdate}
    />
  );
};

const UserFormModalContent: React.FC<{
  user: ManagedUser | null;
  onClose: () => void;
  onCreate: (payload: CreateUserPayload) => Promise<void>;
  onUpdate: (id: string, payload: UpdateUserPayload) => Promise<void>;
}> = ({ user, onClose, onCreate, onUpdate }) => {
  const isEdit = Boolean(user);

  const [role, setRole] = useState<CreatableUserRole>('STUDENT');
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [password, setPassword] = useState('');

  const [studentCode, setStudentCode] = useState('');
  const [homeroomClass, setHomeroomClass] = useState(user?.studentProfile?.homeroomClass || '');
  const [dateOfBirth, setDateOfBirth] = useState(user?.studentProfile?.dateOfBirth || '');
  const [studentStatus, setStudentStatus] = useState<StudentStatus>(user?.studentProfile?.status || 'ACTIVE');

  const [instructorCode, setInstructorCode] = useState('');
  const [department, setDepartment] = useState(user?.instructorProfile?.department || '');
  const [phone, setPhone] = useState(user?.instructorProfile?.phone || '');
  const [teachingActive, setTeachingActive] = useState(user?.instructorProfile?.teachingActive ?? true);

  const {
    isSubmitting,
    error,
    fieldErrors,
    setError,
    setFieldErrors,
    reset: resetSubmit,
    submit,
  } = useFormSubmit();

  const clearFieldError = (field: string) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleClose = () => {
    resetSubmit();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (user) {
      if (!fullName.trim()) {
        setError('Họ và tên không được để trống. VD hợp lệ: Nguyễn Văn Nam');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setError('Email không đúng định dạng. VD hợp lệ: nam.nguyen@edu.vn, student@school.com');
        return;
      }
      if (dateOfBirth && dateOfBirth > getTodayVietnamIsoDate()) {
        setError('Ngày sinh không được ở tương lai. VD hợp lệ: 15/08/2003');
        return;
      }

      const outcome = await submit(
        () =>
          onUpdate(user.id, {
            fullName,
            email,
            department: user.role === 'INSTRUCTOR' ? department : undefined,
            phone: user.role === 'INSTRUCTOR' ? phone : undefined,
            teachingActive: user.role === 'INSTRUCTOR' ? teachingActive : undefined,
            homeroomClass: user.role === 'STUDENT' ? homeroomClass : undefined,
            dateOfBirth: user.role === 'STUDENT' ? dateOfBirth : undefined,
            studentStatus: user.role === 'STUDENT' ? studentStatus : undefined,
          }),
        'Lỗi khi cập nhật'
      );
      if (outcome.ok) {
        onClose();
      }
      return;
    }

    const validationErrors = validateCreateUserInput({
      username,
      email,
      password,
      fullName,
      role,
      studentCode,
      instructorCode,
      dateOfBirth,
    });

    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      return;
    }

    if ((role as string) === 'TRAINING_ADMIN') {
      setError('Hệ thống không cho phép tạo mới trực tiếp tài khoản Admin. Chỉ có thể nâng từ Quản lý đào tạo.');
      return;
    }

    let capturedDetail: ReturnType<typeof getApiErrorDetails> | null = null;
    const outcome = await submit(async () => {
      try {
        await onCreate({
          username,
          email,
          fullName,
          password,
          role,
          studentCode: role === 'STUDENT' ? studentCode : undefined,
          homeroomClass: role === 'STUDENT' ? homeroomClass : undefined,
          dateOfBirth: role === 'STUDENT' ? dateOfBirth : undefined,
          instructorCode: role === 'INSTRUCTOR' ? instructorCode : undefined,
          department: role === 'INSTRUCTOR' ? department : undefined,
          phone: role === 'INSTRUCTOR' ? phone : undefined,
        });
      } catch (err) {
        capturedDetail = getApiErrorDetails(err, 'Có lỗi xảy ra khi tạo tài khoản');
        throw err;
      }
    }, 'Có lỗi xảy ra khi tạo tài khoản');

    if (outcome.ok) {
      onClose();
    } else if (capturedDetail) {
      const detail = capturedDetail as ReturnType<typeof getApiErrorDetails>;
      if (Object.keys(detail.fieldErrors).length > 0) {
        setFieldErrors(detail.fieldErrors);
        setError(detail.message && !detail.message.includes('chưa hợp lệ') ? detail.message : null);
      } else {
        setError(detail.message);
      }
    }
  };

  return (
    <Modal
      isOpen
      onClose={handleClose}
      disableClose={isSubmitting}
      maxWidth="lg"
      headerClassName="border-b border-slate-200 px-6 py-4"
      bodyClassName="flex-1 overflow-y-auto p-0"
      icon={
        <span className="text-indigo-600">
          {isEdit ? <Edit className="h-5 w-5" /> : <UserPlus className="h-5 w-5" />}
        </span>
      }
      title={
        <span className="text-indigo-600 font-semibold text-base">
          {isEdit ? 'Chỉnh sửa thông tin tài khoản & hồ sơ' : 'Thêm tài khoản người dùng mới'}
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        <FormErrorBanner error={error} />

        {user ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 grid grid-cols-2 gap-2">
            <div>
              <span className="text-slate-400 block">Tên đăng nhập:</span>
              <span className="font-semibold text-slate-800 font-mono">@{user.username}</span>
            </div>
            <div>
              <span className="text-slate-400 block">Vai trò:</span>
              <span className="font-semibold text-slate-800">{user.role}</span>
            </div>
            <div>
              <span className="text-slate-400 block">Trạng thái:</span>
              <span className="text-slate-700">{user.isActive ? 'Đang hoạt động' : 'Đã vô hiệu hóa'}</span>
            </div>
            <div>
              <span className="text-slate-400 block">Khóa tạm thời:</span>
              <span className="text-slate-700">{user.lockedUntil ? 'Đang bị khóa' : 'Không'}</span>
            </div>
          </div>
        ) : (
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Vai trò hệ thống <span className="text-rose-500">*</span>
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as CreatableUserRole)}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-sm font-medium text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white"
            >
              <option value="STUDENT">Học viên</option>
              <option value="INSTRUCTOR">Giảng viên</option>
              <option value="TRAINING_MANAGER">Quản lý đào tạo</option>
            </select>

            <div className="mt-2 flex items-start gap-2 rounded-lg bg-indigo-50/70 p-2.5 text-xs text-indigo-900 border border-indigo-100">
              <Info className="h-4 w-4 shrink-0 text-indigo-600 mt-0.5" />
              <span>
                <strong>Lưu ý:</strong> Tài khoản Admin được khởi tạo mặc định và không thể tạo mới trực tiếp. Để cấp quyền Admin, hãy tạo tài khoản với vai trò <strong>Quản lý đào tạo</strong>, sau đó thực hiện nâng quyền tại danh sách tài khoản.
              </span>
            </div>
          </div>
        )}

        <div className={isEdit ? 'space-y-4' : 'grid grid-cols-1 gap-4 sm:grid-cols-2'}>
          {!isEdit && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tên đăng nhập <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  clearFieldError('username');
                }}
                placeholder="VD: nam_nguyen"
                className={inputClass(Boolean(fieldErrors.username))}
              />
              {fieldErrors.username && (
                <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.username}</p>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Họ và tên <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                clearFieldError('fullName');
              }}
              placeholder="VD: Nguyễn Văn Nam"
              className={inputClass(Boolean(fieldErrors.fullName), isEdit ? 'p-2.5' : '')}
            />
            {fieldErrors.fullName && (
              <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.fullName}</p>
            )}
          </div>
        </div>

        <div className={isEdit ? 'space-y-4' : 'grid grid-cols-1 gap-4 sm:grid-cols-2'}>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {isEdit ? 'Email liên hệ' : 'Địa chỉ Email'} <span className="text-rose-500">*</span>
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                clearFieldError('email');
              }}
              placeholder="VD: nam@edu.vn"
              className={inputClass(Boolean(fieldErrors.email), isEdit ? 'p-2.5' : '')}
            />
            {fieldErrors.email && (
              <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.email}</p>
            )}
          </div>

          {!isEdit && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Mật khẩu khởi tạo <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearFieldError('password');
                }}
                placeholder="VD: Password@123"
                className={inputClass(Boolean(fieldErrors.password), 'font-mono')}
              />
              {fieldErrors.password && (
                <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.password}</p>
              )}
            </div>
          )}
        </div>

        {((!isEdit && role === 'STUDENT') || (user?.role === 'STUDENT' && user.studentProfile)) && (
          <div className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-4 space-y-3">
            <span className="text-xs font-bold text-emerald-800 uppercase tracking-wide block">
              {user?.studentProfile
                ? `Hồ sơ Học viên (MSSV: ${user.studentProfile.studentCode})`
                : 'Thông tin hồ sơ Học viên'}
            </span>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {!isEdit && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Mã học viên (MSSV) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={studentCode}
                    onChange={(e) => {
                      setStudentCode(e.target.value);
                      clearFieldError('studentCode');
                    }}
                    placeholder="VD: SE170123"
                    className={inputClass(Boolean(fieldErrors.studentCode), 'bg-white')}
                  />
                  {fieldErrors.studentCode && (
                    <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.studentCode}</p>
                  )}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Lớp sinh hoạt</label>
                <input
                  type="text"
                  value={homeroomClass}
                  onChange={(e) => setHomeroomClass(e.target.value)}
                  placeholder={isEdit ? undefined : 'VD: K17-SE01'}
                  className={inputClass(false, 'bg-white')}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Ngày sinh</label>
                <input
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => {
                    setDateOfBirth(e.target.value);
                    clearFieldError('dateOfBirth');
                  }}
                  className={inputClass(Boolean(fieldErrors.dateOfBirth), 'bg-white')}
                />
                {fieldErrors.dateOfBirth && (
                  <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.dateOfBirth}</p>
                )}
              </div>
            </div>
            {isEdit && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Trạng thái học vụ</label>
                <select
                  value={studentStatus}
                  onChange={(e) => setStudentStatus(e.target.value as StudentStatus)}
                  className="w-full rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-800"
                >
                  <option value="ACTIVE">ACTIVE - Đang học bình thường</option>
                  <option value="SUSPENDED">SUSPENDED - Tạm ngưng học vụ</option>
                  <option value="INACTIVE">INACTIVE - Đã thôi học / Nghỉ học</option>
                </select>
              </div>
            )}
          </div>
        )}

        {((!isEdit && role === 'INSTRUCTOR') || (user?.role === 'INSTRUCTOR' && user.instructorProfile)) && (
          <div className="rounded-xl border border-blue-100 bg-blue-50/40 p-4 space-y-3">
            <span className="text-xs font-bold text-blue-800 uppercase tracking-wide block">
              {user?.instructorProfile
                ? `Hồ sơ Giảng viên (Mã: ${user.instructorProfile.instructorCode})`
                : 'Thông tin hồ sơ Giảng viên'}
            </span>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {!isEdit && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Mã giảng viên <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={instructorCode}
                    onChange={(e) => {
                      setInstructorCode(e.target.value);
                      clearFieldError('instructorCode');
                    }}
                    placeholder="VD: GV004"
                    className={inputClass(Boolean(fieldErrors.instructorCode), 'bg-white')}
                  />
                  {fieldErrors.instructorCode && (
                    <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.instructorCode}</p>
                  )}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Khoa / Bộ môn</label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder={isEdit ? undefined : 'VD: Công nghệ thông tin'}
                  className={inputClass(false, 'bg-white')}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Số điện thoại</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    clearFieldError('phone');
                  }}
                  placeholder={isEdit ? undefined : 'VD: 0912345678'}
                  className={inputClass(Boolean(fieldErrors.phone), 'bg-white')}
                />
                {fieldErrors.phone && (
                  <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.phone}</p>
                )}
              </div>
            </div>
            {isEdit && (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="teachingActive"
                  checked={teachingActive}
                  onChange={(e) => setTeachingActive(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                />
                <label htmlFor="teachingActive" className="text-xs font-medium text-slate-700 cursor-pointer">
                  Sẵn sàng nhận phân công giảng dạy lớp mới
                </label>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <Button type="button" variant="outline" onClick={handleClose} disabled={isSubmitting}>
            Hủy
          </Button>
          <Button
            type="submit"
            isLoading={isSubmitting}
            leftIcon={isEdit && !isSubmitting ? <Save className="h-4 w-4" /> : undefined}
          >
            {isSubmitting ? (isEdit ? 'Đang lưu...' : 'Đang tạo...') : isEdit ? 'Lưu thay đổi' : 'Tạo tài khoản'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
