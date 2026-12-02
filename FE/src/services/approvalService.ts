import { axiosClient } from './axiosClient';
import { extractItems, normalizePageRequest, toNullableNumber, toPageResult } from './apiUtils';
import type { PageRequest, PageResult } from '../types/pagination';
import type { ClassOffering } from '../types/classOffering';
import type {
  ApprovalFilter,
  ApprovalStats,
  ApprovalSummaryItem,
  ClassResultDetail,
  ClassResultItem,
} from '../types/approval';
import { classService } from './classService';

interface BackendClassResultsResponse {
  classId: number;
  classCode: string;
  gradingStatus: 'DRAFT' | 'SUBMITTED' | 'CONFIRMED';
  version: number;
  midtermWeight: number;
  finalWeight: number;
  submittedAt: string | null;
  confirmedAt: string | null;
  returnReason: string | null;
  items: Array<{
    studentId: number;
    studentCode: string;
    fullName: string;
    enrollmentStatus: 'ENROLLED' | 'COMPLETED' | 'CANCELLED';
    midtermScore: number | null;
    finalScore: number | null;
    totalScore: number | null;
    attendanceRate: number | null;
    finalStatus: 'IN_PROGRESS' | 'PASSED' | 'FAILED';
  }>;
}

function mapClassToApprovalSummary(cls: ClassOffering): ApprovalSummaryItem {
  return {
    classId: cls.id,
    classCode: cls.classCode,
    courseCode: cls.course.code,
    courseName: cls.course.name,
    semester: cls.semester,
    instructorName: cls.instructor?.fullName || 'Chưa phân công',
    classStatus: cls.status,
    gradingStatus: cls.gradingStatus,
    studentsCount: cls.enrolledCount,
    sessionsCount: 0,
    unlockedSessionsCount: 0,
    submittedAt: cls.submittedAt || undefined,
    confirmedAt: undefined,
    returnReason: cls.returnReason || undefined,
    hasIncompleteGrades: false,
  };
}

export const approvalService = {
  async getApprovalListPaged(
    filter: ApprovalFilter = {},
    pageReq?: PageRequest
  ): Promise<PageResult<ApprovalSummaryItem>> {
    const normalized = normalizePageRequest(pageReq);

    if (filter.gradingStatus === 'DRAFT') {
      const classes = await classService.getClasses({
        semester: filter.semester,
        keyword: filter.keyword,
        gradingStatus: 'DRAFT',
      });
      const returnedClasses = classes.filter(
        (cls) => cls.gradingStatus === 'DRAFT' && Boolean(cls.returnReason)
      );
      const start = normalized.page * normalized.size;
      const pageItems = returnedClasses
        .slice(start, start + normalized.size)
        .map(mapClassToApprovalSummary);

      return toPageResult(
        {
          items: pageItems,
          page: normalized.page,
          size: normalized.size,
          totalElements: returnedClasses.length,
          totalPages:
            returnedClasses.length > 0 ? Math.ceil(returnedClasses.length / normalized.size) : 0,
        },
        (item) => item,
        normalized.page,
        normalized.size
      );
    }

    const paged = await classService.getClassesPaged(
      {
        semester: filter.semester,
        keyword: filter.keyword,
        gradingStatus:
          filter.gradingStatus && filter.gradingStatus !== 'ALL'
            ? filter.gradingStatus
            : undefined,
      },
      normalized
    );

    return toPageResult(
      {
        ...paged,
        items: paged.items.map(mapClassToApprovalSummary),
      },
      (item) => item,
      paged.page,
      paged.size
    );
  },

  async getApprovalList(filter: ApprovalFilter = {}): Promise<ApprovalSummaryItem[]> {
    const classes = await classService.getClasses({
      semester: filter.semester,
      keyword: filter.keyword,
    });

    const targetClasses = classes.filter((cls) => {
      if (filter.gradingStatus && filter.gradingStatus !== 'ALL') {
        if (filter.gradingStatus === 'DRAFT') {
          return cls.gradingStatus === 'DRAFT' && Boolean(cls.returnReason);
        }
        return cls.gradingStatus === filter.gradingStatus;
      }
      return true;
    });

    return targetClasses.map(mapClassToApprovalSummary);
  },

  async getApprovalStats(): Promise<ApprovalStats> {
    const classes = await classService.getClasses();

    const pending = classes.filter((c) => c.gradingStatus === 'SUBMITTED').length;
    const confirmed = classes.filter((c) => c.gradingStatus === 'CONFIRMED').length;
    const draftOrReturned = classes.filter(
      (c) => c.gradingStatus === 'DRAFT' && Boolean(c.returnReason)
    ).length;

    return {
      total: pending + confirmed + draftOrReturned,
      pending,
      confirmed,
      draftOrReturned,
    };
  },

  async getClassResults(classId: string): Promise<ClassResultDetail> {
    const [resultsRes, classInfo, sessions] = await Promise.all([
      axiosClient.get<BackendClassResultsResponse>(`/classes/${classId}/results`),
      classService.getClassById(classId),
      classService.getSessions(classId).catch(() => []),
    ]);

    const res = resultsRes.data;
    const rawItems: ClassResultItem[] = extractItems<BackendClassResultsResponse['items'][number]>(res).map((it) => ({
      studentId: String(it.studentId),
      studentCode: it.studentCode,
      fullName: it.fullName,
      enrollmentStatus: it.enrollmentStatus,
      midtermScore: toNullableNumber(it.midtermScore),
      finalScore: toNullableNumber(it.finalScore),
      totalScore: toNullableNumber(it.totalScore),
      attendanceRate: toNullableNumber(it.attendanceRate),
      finalStatus: it.finalStatus,
    }));

    const mWeight = Number(res.midtermWeight ?? classInfo.midtermWeight);
    const fWeight = Number(res.finalWeight ?? classInfo.finalWeight);

    const items: ClassResultItem[] = rawItems.map((it) => {
      const rate = it.attendanceRate !== null ? it.attendanceRate : null;
      const total =
        it.totalScore !== null
          ? it.totalScore
          : it.midtermScore !== null && it.finalScore !== null
          ? Math.round((it.midtermScore * mWeight + it.finalScore * fWeight) * 100) / 100
          : null;

      let status = it.finalStatus;
      if (status === 'IN_PROGRESS' && total !== null && rate !== null) {
        const pass = total >= classInfo.passScore && rate >= classInfo.minAttendancePct;
        status = pass ? 'PASSED' : 'FAILED';
      }

      return {
        ...it,
        totalScore: total,
        attendanceRate: rate,
        finalStatus: status,
      };
    });

    const unlockedCount = sessions.filter((s) => !s.attendanceLocked).length;

    return {
      classId: String(res.classId),
      classCode: res.classCode,
      courseCode: classInfo.course.code,
      courseName: classInfo.course.name,
      semester: classInfo.semester,
      instructorName: classInfo.instructor?.fullName || 'Chưa gán giảng viên',
      classStatus: classInfo.status,
      gradingStatus: res.gradingStatus,
      version: res.version,
      midtermWeight: Number(res.midtermWeight ?? classInfo.midtermWeight),
      finalWeight: Number(res.finalWeight ?? classInfo.finalWeight),
      minAttendancePct: classInfo.minAttendancePct,
      passScore: classInfo.passScore,
      submittedAt: res.submittedAt || undefined,
      confirmedAt: res.confirmedAt || undefined,
      returnReason: res.returnReason || undefined,
      sessionsCount: sessions.length,
      unlockedSessionsCount: unlockedCount,
      items,
    };
  },

  async confirmResults(classId: string): Promise<ClassResultDetail> {
    await axiosClient.post(`/classes/${classId}/results/confirm`);
    return this.getClassResults(classId);
  },

  async returnResults(classId: string, reason: string): Promise<ClassResultDetail> {
    await axiosClient.post(`/classes/${classId}/results/return`, { reason: reason.trim() });
    return this.getClassResults(classId);
  },

  async completeClass(classId: string): Promise<ClassResultDetail> {
    await axiosClient.post(`/classes/${classId}/complete`);
    return this.getClassResults(classId);
  },

  async unlockSession(sessionId: string, reason: string): Promise<void> {
    await axiosClient.post(`/sessions/${sessionId}/unlock`, { reason: reason.trim() });
  },
};
