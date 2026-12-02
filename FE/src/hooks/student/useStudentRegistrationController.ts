import { useState, useMemo, useCallback, useEffect } from 'react';
import { usePagination, type UsePaginationResult } from '@/hooks/usePagination';
import {
  useOpenClassesPagedQuery,
  useStudentEnrollmentsPagedQuery,
  useStudentAllEnrollmentsQuery,
  useStudentEnrollmentMutations,
} from '@/hooks/queries/useStudentQueries';
import type { OpenClass, StudentEnrollment } from '@/types/student';

export type EnrollmentStatusFilter = 'ALL' | 'ENROLLED' | 'CANCELLED' | 'COMPLETED';

export interface UseStudentRegistrationControllerResult {
  activeTab: 'open' | 'registered';
  setActiveTab: (tab: 'open' | 'registered') => void;
  searchTerm: string;
  setSearchTerm: (val: string) => void;
  selectedSemester: string;
  setSelectedSemester: (val: string) => void;
  enrollmentStatusFilter: EnrollmentStatusFilter;
  setEnrollmentStatusFilter: (status: EnrollmentStatusFilter) => void;
  semesters: string[];
  openClassesCount: number;
  filteredOpenClasses: OpenClass[];
  enrollments: StudentEnrollment[];
  registeredEnrollments: StudentEnrollment[];
  filteredEnrollments: StudentEnrollment[];
  registeredClassIds: string[];
  openPagination: ReturnType<UsePaginationResult['toPaginationProps']>;
  enrollmentsPagination: ReturnType<UsePaginationResult['toPaginationProps']>;
  registeringClass: OpenClass | null;
  setRegisteringClass: (cls: OpenClass | null) => void;
  isLoading: boolean;
  isSubmittingRegister: boolean;
  currentTimestamp: number;
  confirmRegister: () => Promise<void>;
  cancelEnrollment: (enrollmentId: string) => Promise<void>;
}

export function useStudentRegistrationController(): UseStudentRegistrationControllerResult {
  const [activeTab, setActiveTab] = useState<'open' | 'registered'>('open');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSemester, setSelectedSemester] = useState('ALL');
  const [enrollmentStatusFilter, setEnrollmentStatusFilter] =
    useState<EnrollmentStatusFilter>('ALL');
  const [registeringClass, setRegisteringClass] = useState<OpenClass | null>(null);
  const [currentTimestamp, setCurrentTimestamp] = useState(() => Date.now());

  useEffect(() => {
    const updateNow = () => setCurrentTimestamp(Date.now());
    const timer = window.setInterval(updateNow, 30000);
    window.addEventListener('focus', updateNow);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', updateNow);
    };
  }, []);

  const openPagination = usePagination();
  const enrollmentsPagination = usePagination();

  const { data: openPaged, isLoading: isOpenLoading } = useOpenClassesPagedQuery(
    {
      page: openPagination.page,
      size: openPagination.size,
    },
    {
      keyword: searchTerm.trim(),
      semester: selectedSemester,
    }
  );

  const { data: enrollmentsPaged, isLoading: isEnrollmentsLoading } =
    useStudentEnrollmentsPagedQuery(enrollmentStatusFilter, {
      page: enrollmentsPagination.page,
      size: enrollmentsPagination.size,
    });

  const { data: allEnrollmentsData } = useStudentAllEnrollmentsQuery();

  const { enrollClass, isEnrolling, cancelEnrollment: cancelMutation } =
    useStudentEnrollmentMutations();

  const classesList = useMemo(() => openPaged?.items ?? [], [openPaged]);
  const pagedEnrollments = useMemo(() => enrollmentsPaged?.items ?? [], [enrollmentsPaged]);
  const enrollments = useMemo(
    () => (Array.isArray(allEnrollmentsData) ? allEnrollmentsData : pagedEnrollments),
    [allEnrollmentsData, pagedEnrollments]
  );

  const registeredEnrollments = useMemo(
    () => enrollments.filter((e) => e.status === 'ENROLLED'),
    [enrollments]
  );

  const registeredClassIds = useMemo(
    () => registeredEnrollments.map((e) => e.classId),
    [registeredEnrollments]
  );

  const filteredOpenClasses = useMemo(
    () =>
      classesList.filter((c) => {
        const kw = searchTerm.trim().toLowerCase();
        const matchSearch =
          !kw ||
          c.courseName.toLowerCase().includes(kw) ||
          c.courseCode.toLowerCase().includes(kw) ||
          (c.classCode || '').toLowerCase().includes(kw) ||
          c.teacherName.toLowerCase().includes(kw) ||
          c.id.toLowerCase().includes(kw);
        const matchSemester = selectedSemester === 'ALL' || c.semester === selectedSemester;
        return matchSearch && matchSemester;
      }),
    [classesList, searchTerm, selectedSemester]
  );

  const filteredEnrollments = useMemo(
    () =>
      pagedEnrollments.filter(
        (e) => enrollmentStatusFilter === 'ALL' || e.status === enrollmentStatusFilter
      ),
    [pagedEnrollments, enrollmentStatusFilter]
  );

  const semesters = useMemo(() => {
    const fromClasses = classesList.map((c) => c.semester).filter(Boolean);
    const fromEnrollments = enrollments.map((e) => e.semester).filter(Boolean);
    return Array.from(new Set([...fromClasses, ...fromEnrollments]));
  }, [classesList, enrollments]);

  const confirmRegister = useCallback(async () => {
    if (!registeringClass || isEnrolling) return;
    try {
      await enrollClass(registeringClass);
      setRegisteringClass(null);
    } catch {
    }
  }, [registeringClass, isEnrolling, enrollClass]);

  const cancelEnrollment = useCallback(
    async (enrollmentId: string) => {
      const enr = enrollments.find((e) => e.enrollmentId === enrollmentId);
      const label = enr ? `[${enr.courseCode}] ${enr.courseName}` : '';
      const details = label ? `học phần ${label}` : 'lớp này';
      if (
        !confirm(
          `Bạn có chắc chắn muốn hủy đăng ký ${details} không? Chỗ ngồi của bạn sẽ được giải phóng.`
        )
      ) {
        return;
      }
      await cancelMutation({ enrollmentId, label }).catch(() => {});
    },
    [enrollments, cancelMutation]
  );

  const handleSearchChange = useCallback(
    (val: string) => {
      setSearchTerm(val);
      openPagination.resetPage();
    },
    [openPagination]
  );

  const handleSemesterChange = useCallback(
    (val: string) => {
      setSelectedSemester(val);
      openPagination.resetPage();
    },
    [openPagination]
  );

  const handleEnrollmentStatusFilterChange = useCallback(
    (status: EnrollmentStatusFilter) => {
      setEnrollmentStatusFilter(status);
      enrollmentsPagination.resetPage();
    },
    [enrollmentsPagination]
  );

  return {
    activeTab,
    setActiveTab,
    searchTerm,
    setSearchTerm: handleSearchChange,
    selectedSemester,
    setSelectedSemester: handleSemesterChange,
    enrollmentStatusFilter,
    setEnrollmentStatusFilter: handleEnrollmentStatusFilterChange,
    semesters,
    openClassesCount: openPaged?.totalElements ?? classesList.length,
    filteredOpenClasses,
    enrollments,
    registeredEnrollments,
    filteredEnrollments,
    registeredClassIds,
    openPagination: openPagination.toPaginationProps(openPaged),
    enrollmentsPagination: enrollmentsPagination.toPaginationProps(enrollmentsPaged),
    registeringClass,
    setRegisteringClass,
    isLoading: isOpenLoading || isEnrollmentsLoading,
    isSubmittingRegister: isEnrolling,
    currentTimestamp,
    confirmRegister,
    cancelEnrollment,
  };
}
