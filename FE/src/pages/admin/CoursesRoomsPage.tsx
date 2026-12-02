import { useState, useMemo } from 'react';
import {
  BookOpen,
  DoorOpen,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Building,
  GraduationCap,
} from 'lucide-react';
import { courseService } from '../../services/courseService';
import { roomService } from '../../services/roomService';
import type { CourseItem, CourseFilter } from '../../types/course';
import type { RoomItem, RoomFilter } from '../../types/room';
import { CourseTable } from '../../components/admin/courses/CourseTable';
import { CourseFormModal } from '../../components/admin/courses/CourseFormModal';
import { RoomTable } from '../../components/admin/rooms/RoomTable';
import { RoomFormModal } from '../../components/admin/rooms/RoomFormModal';
import { useAuth } from '../../contexts/AuthContext';
import { usePagination } from '../../hooks/usePagination';
import {
  useCoursesPagedQuery,
  useRoomsPagedQuery,
  useCourseMutations,
  useRoomMutations,
} from '../../hooks/queries/useCoursesRoomsQueries';

export default function CoursesRoomsPage() {
  const { user } = useAuth();
  const canManage = user?.role === 'TRAINING_ADMIN';

  const [activeTab, setActiveTab] = useState<'courses' | 'rooms'>('courses');

  const [courseFilter, setCourseFilter] = useState<CourseFilter>({ keyword: '', isActive: 'ALL' });
  const coursePagination = usePagination();
  const [isCreateCourseOpen, setIsCreateCourseOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<CourseItem | null>(null);

  const [roomFilter, setRoomFilter] = useState<RoomFilter>({ keyword: '', isActive: 'ALL' });
  const roomPagination = usePagination();
  const [isCreateRoomOpen, setIsCreateRoomOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<RoomItem | null>(null);

  const { data: coursesPaged, isLoading: isCoursesLoading } = useCoursesPagedQuery(
    courseFilter,
    { page: coursePagination.page, size: coursePagination.size }
  );

  const { data: roomsPaged, isLoading: isRoomsLoading } = useRoomsPagedQuery(
    roomFilter,
    { page: roomPagination.page, size: roomPagination.size },
    canManage
  );

  const { data: allCoursesSummary } = useCoursesPagedQuery(
    { keyword: '', isActive: 'ALL' },
    { page: 0, size: 1 }
  );

  const { data: activeCoursesPaged } = useCoursesPagedQuery(
    { keyword: '', isActive: true },
    { page: 0, size: 1 }
  );

  const { data: allRoomsSummary } = useRoomsPagedQuery(
    { keyword: '', isActive: 'ALL' },
    { page: 0, size: 1 },
    canManage
  );

  const { data: activeRoomsPaged } = useRoomsPagedQuery(
    { keyword: '', isActive: true },
    { page: 0, size: 1 },
    canManage
  );

  const { data: inactiveRoomsPaged } = useRoomsPagedQuery(
    { keyword: '', isActive: false },
    { page: 0, size: 1 },
    canManage
  );

  const courseMutations = useCourseMutations();
  const roomMutations = useRoomMutations();

  const courses = useMemo(() => coursesPaged?.items ?? [], [coursesPaged]);
  const rooms = useMemo(() => roomsPaged?.items ?? [], [roomsPaged]);

  const activeCoursesCount = activeCoursesPaged?.totalElements ?? courses.filter((c) => c.isActive).length;
  const activeRoomsCount = activeRoomsPaged?.totalElements ?? rooms.filter((r) => r.isActive).length;
  const inactiveRoomsCount =
    inactiveRoomsPaged?.totalElements ?? rooms.filter((r) => !r.isActive).length;
  const totalCoursesCount = allCoursesSummary?.totalElements ?? coursesPaged?.totalElements ?? courses.length;
  const totalRoomsCount = allRoomsSummary?.totalElements ?? roomsPaged?.totalElements ?? rooms.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">
              {canManage ? 'Quản lý Khóa học & Phòng học' : 'Danh mục Khóa học'}
            </h1>
            {!canManage && (
              <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">
                Chế độ Giám sát (Chỉ đọc)
              </span>
            )}
          </div>
        </div>

        {canManage && (
          <div className="flex items-center gap-2">
            {activeTab === 'courses' ? (
              <button
                onClick={() => setIsCreateCourseOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 transition"
              >
                <Plus className="h-4 w-4" />
                <span>Thêm Môn học mới</span>
              </button>
            ) : (
              <button
                onClick={() => setIsCreateRoomOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 transition"
              >
                <Plus className="h-4 w-4" />
                <span>Thêm Phòng học mới</span>
              </button>
            )}
          </div>
        )}
      </div>

      <div className={`grid grid-cols-2 gap-4 ${canManage ? 'sm:grid-cols-4' : 'sm:grid-cols-2'}`}>
        <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Tổng môn học</span>
            <BookOpen className="h-5 w-5 text-indigo-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{totalCoursesCount}</p>
          <p className="text-xs text-slate-500 mt-1">{activeCoursesCount} môn đang kích hoạt</p>
        </div>

        <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Môn đang mở</span>
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-600">{activeCoursesCount}</p>
          <p className="text-xs text-slate-500 mt-1">Sẵn sàng mở lớp học</p>
        </div>

        {canManage && (
          <>
            <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Tổng phòng học</span>
                <DoorOpen className="h-5 w-5 text-indigo-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">{totalRoomsCount}</p>
              <p className="text-xs text-slate-500 mt-1">{activeRoomsCount} phòng hoạt động</p>
            </div>

            <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Phòng bảo trì</span>
                <Building className="h-5 w-5 text-rose-500" />
              </div>
              <p className="mt-2 text-2xl font-bold text-rose-600">{inactiveRoomsCount}</p>
              <p className="text-xs text-slate-500 mt-1">Đang tạm khóa xếp lịch</p>
            </div>
          </>
        )}
      </div>

      <div className="border-b border-slate-200 flex items-center justify-between bg-white px-4 rounded-xl shadow-xs">
        <div className="flex gap-4">
          <button
            onClick={() => setActiveTab('courses')}
            className={`flex items-center gap-2 py-4 px-2 border-b-2 text-sm font-semibold transition ${
              activeTab === 'courses'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <GraduationCap className="h-4 w-4" />
            <span>Danh mục Môn học ({totalCoursesCount})</span>
          </button>
          {canManage && (
            <button
              onClick={() => setActiveTab('rooms')}
              className={`flex items-center gap-2 py-4 px-2 border-b-2 text-sm font-semibold transition ${
                activeTab === 'rooms'
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <DoorOpen className="h-4 w-4" />
              <span>Danh mục Phòng học ({totalRoomsCount})</span>
            </button>
          )}
        </div>

        {activeTab === 'courses' ? (
          <div className="flex items-center gap-3 py-2">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Tìm mã hoặc tên môn..."
                value={courseFilter.keyword || ''}
                onChange={(e) => {
                  setCourseFilter((prev) => ({ ...prev, keyword: e.target.value }));
                  coursePagination.resetPage();
                }}
                className="rounded-xl border border-slate-300 py-1.5 pl-9 pr-3 text-xs focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600 w-48 sm:w-64"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <Filter className="h-3.5 w-3.5 text-slate-400" />
              <select
                value={courseFilter.isActive === undefined ? 'ALL' : String(courseFilter.isActive)}
                onChange={(e) => {
                  const val = e.target.value;
                  setCourseFilter((prev) => ({
                    ...prev,
                    isActive: val === 'ALL' ? 'ALL' : val === 'true',
                  }));
                  coursePagination.resetPage();
                }}
                className="rounded-xl border border-slate-300 py-1.5 px-2.5 text-xs focus:border-indigo-600 focus:outline-none"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="true">Đang mở</option>
                <option value="false">Tạm khóa</option>
              </select>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3 py-2">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Tìm mã phòng, tòa nhà..."
                value={roomFilter.keyword || ''}
                onChange={(e) => {
                  setRoomFilter((prev) => ({ ...prev, keyword: e.target.value }));
                  roomPagination.resetPage();
                }}
                className="rounded-xl border border-slate-300 py-1.5 pl-9 pr-3 text-xs focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600 w-48 sm:w-64"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <Filter className="h-3.5 w-3.5 text-slate-400" />
              <select
                value={roomFilter.isActive === undefined ? 'ALL' : String(roomFilter.isActive)}
                onChange={(e) => {
                  const val = e.target.value;
                  setRoomFilter((prev) => ({
                    ...prev,
                    isActive: val === 'ALL' ? 'ALL' : val === 'true',
                  }));
                  roomPagination.resetPage();
                }}
                className="rounded-xl border border-slate-300 py-1.5 px-2.5 text-xs focus:border-indigo-600 focus:outline-none"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="true">Sẵn sàng</option>
                <option value="false">Bảo trì</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {activeTab === 'courses' ? (
        <CourseTable
          courses={courses}
          isLoading={isCoursesLoading}
          canManage={canManage}
          pagination={coursePagination.toPaginationProps(coursesPaged)}
          onEdit={async (c) => {
            try {
              const fresh = await courseService.getCourseById(c.id);
              setEditingCourse(fresh);
            } catch {
              setEditingCourse(c);
            }
          }}
          onToggleStatus={(c) => {
            courseMutations.toggleCourseStatus(c).catch(() => {});
          }}
        />
      ) : (
        <RoomTable
          rooms={rooms}
          isLoading={isRoomsLoading}
          canManage={canManage}
          pagination={roomPagination.toPaginationProps(roomsPaged)}
          onEdit={async (r) => {
            try {
              const fresh = await roomService.getRoomById(r.id);
              setEditingRoom(fresh);
            } catch {
              setEditingRoom(r);
            }
          }}
          onToggleStatus={(r) => {
            roomMutations.toggleRoomStatus(r).catch(() => {});
          }}
        />
      )}

      <CourseFormModal
        isOpen={isCreateCourseOpen || Boolean(editingCourse)}
        course={editingCourse}
        onClose={() => {
          setIsCreateCourseOpen(false);
          setEditingCourse(null);
        }}
        onCreate={async (payload) => {
          await courseMutations.createCourse(payload);
        }}
        onUpdate={async (id, payload) => {
          await courseMutations.updateCourse({ id, payload });
        }}
      />

      <RoomFormModal
        isOpen={isCreateRoomOpen || Boolean(editingRoom)}
        room={editingRoom}
        onClose={() => {
          setIsCreateRoomOpen(false);
          setEditingRoom(null);
        }}
        onCreate={async (payload) => {
          await roomMutations.createRoom(payload);
        }}
        onUpdate={async (id, payload) => {
          await roomMutations.updateRoom({ id, payload });
        }}
      />
    </div>
  );
}
