import { createBrowserRouter, Navigate } from 'react-router';
import AdminLayout from '../layouts/AdminLayout';
import TeacherLayout from '../layouts/TeacherLayout';
import StudentLayout from '../layouts/StudentLayout';
import { ProtectedRoute } from './ProtectedRoute';
import { RouteErrorBoundary } from '../components/common/RouteErrorBoundary';
import { ROUTES } from './paths';
import { useAuth } from '../contexts/AuthContext';

function RootRedirect() {
  const { role, isAuthenticated } = useAuth();
  if (!isAuthenticated) {
    return <Navigate to={ROUTES.AUTH.LOGIN} replace />;
  }
  if (role === 'INSTRUCTOR') {
    return <Navigate to={ROUTES.TEACHER.SCHEDULE} replace />;
  }
  if (role === 'STUDENT') {
    return <Navigate to={ROUTES.STUDENT.SCHEDULE} replace />;
  }
  return <Navigate to={ROUTES.ADMIN.DASHBOARD} replace />;
}

export const router = createBrowserRouter([
  {
    path: ROUTES.HOME,
    element: <RootRedirect />,
    errorElement: <RouteErrorBoundary />,
  },

  {
    path: ROUTES.AUTH.LOGIN,
    lazy: async () => {
      const { default: LoginPage } = await import('../pages/auth/LoginPage');
      return { Component: LoginPage };
    },
    errorElement: <RouteErrorBoundary />,
  },

  {
    element: <ProtectedRoute allowedRoles={['TRAINING_ADMIN', 'TRAINING_MANAGER']} />,
    errorElement: <RouteErrorBoundary />,
    children: [
      {
        path: ROUTES.ADMIN.ROOT,
        element: <AdminLayout />,
        children: [
          {
            index: true,
            lazy: async () => {
              const { default: DashboardPage } = await import('../pages/admin/DashboardPage');
              return { Component: DashboardPage };
            },
          },
          {
            path: 'firewall',
            lazy: async () => {
              const { default: FirewallPage } = await import('../pages/admin/FirewallPage');
              return { Component: FirewallPage };
            },
          },
          {
            path: 'courses-rooms',
            lazy: async () => {
              const { default: CoursesRoomsPage } = await import('../pages/admin/CoursesRoomsPage');
              return { Component: CoursesRoomsPage };
            },
          },
          {
            path: 'classes',
            lazy: async () => {
              const { default: ClassesPage } = await import('../pages/admin/ClassesPage');
              return { Component: ClassesPage };
            },
          },
          {
            path: 'users',
            element: <ProtectedRoute allowedRoles={['TRAINING_ADMIN']} />,
            children: [
              {
                index: true,
                lazy: async () => {
                  const { default: UsersPage } = await import('../pages/admin/UsersPage');
                  return { Component: UsersPage };
                },
              },
            ],
          },
          {
            path: 'approvals',
            element: <ProtectedRoute allowedRoles={['TRAINING_ADMIN']} />,
            children: [
              {
                index: true,
                lazy: async () => {
                  const { default: ApprovalsPage } = await import('../pages/admin/ApprovalsPage');
                  return { Component: ApprovalsPage };
                },
              },
            ],
          },
        ],
      },
    ],
  },

  {
    element: <ProtectedRoute allowedRoles={['INSTRUCTOR']} />,
    errorElement: <RouteErrorBoundary />,
    children: [
      {
        path: ROUTES.TEACHER.ROOT,
        element: <TeacherLayout />,
        children: [
          {
            index: true,
            element: <Navigate to={ROUTES.TEACHER.SCHEDULE} replace />,
          },
          {
            path: 'schedule',
            lazy: async () => {
              const { default: TeacherSchedulePage } = await import(
                '../pages/teacher/TeacherSchedulePage'
              );
              return { Component: TeacherSchedulePage };
            },
          },
          {
            path: 'classes',
            lazy: async () => {
              const { default: TeacherClassesPage } = await import(
                '../pages/teacher/TeacherClassesPage'
              );
              return { Component: TeacherClassesPage };
            },
          },
          {
            path: 'grades',
            lazy: async () => {
              const { default: TeacherGradesPage } = await import(
                '../pages/teacher/TeacherGradesPage'
              );
              return { Component: TeacherGradesPage };
            },
          },
        ],
      },
    ],
  },

  {
    element: <ProtectedRoute allowedRoles={['STUDENT']} />,
    errorElement: <RouteErrorBoundary />,
    children: [
      {
        path: ROUTES.STUDENT.ROOT,
        element: <StudentLayout />,
        children: [
          {
            index: true,
            element: <Navigate to={ROUTES.STUDENT.SCHEDULE} replace />,
          },
          {
            path: 'schedule',
            lazy: async () => {
              const { default: StudentSchedulePage } = await import(
                '../pages/student/StudentSchedulePage'
              );
              return { Component: StudentSchedulePage };
            },
          },
          {
            path: 'registration',
            lazy: async () => {
              const { default: StudentRegistrationPage } = await import(
                '../pages/student/StudentRegistrationPage'
              );
              return { Component: StudentRegistrationPage };
            },
          },
          {
            path: 'grades',
            lazy: async () => {
              const { default: StudentGradesPage } = await import(
                '../pages/student/StudentGradesPage'
              );
              return { Component: StudentGradesPage };
            },
          },
          {
            path: 'profile',
            lazy: async () => {
              const { default: StudentProfilePage } = await import(
                '../pages/student/StudentProfilePage'
              );
              return { Component: StudentProfilePage };
            },
          },
        ],
      },
    ],
  },

  {
    path: ROUTES.UNAUTHORIZED,
    element: (
      <div className="flex h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
        <h1 className="text-2xl font-bold text-slate-800">Truy cập bị từ chối</h1>
        <p className="mt-2 max-w-md text-sm text-slate-500">
          Bạn không có quyền truy cập vào phân hệ này.
        </p>
      </div>
    ),
  },

  {
    path: '*',
    element: (
      <div className="flex h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
        <h1 className="text-2xl font-bold text-slate-800">Trang không tồn tại</h1>
        <p className="mt-2 max-w-md text-sm text-slate-500">
          Đường dẫn bạn yêu cầu không tồn tại hoặc đã được di chuyển.
        </p>
      </div>
    ),
  },
]);

export { ROUTES } from './paths';
