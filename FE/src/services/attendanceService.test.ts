import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  attendanceService,
  resolveNextAttendanceVersion,
  saveAndLockSessionAttendance,
  type AttendanceSheet,
} from './attendanceService';

function makeSheet(version: number): AttendanceSheet {
  return {
    sessionId: '10',
    classId: '7',
    classCode: 'JAVA101-P01',
    sessionDate: '2026-11-30',
    startTime: '13:30:00',
    endTime: '16:30:00',
    version,
    attendanceLocked: false,
    lockedAt: null,
    items: [],
  };
}

describe('resolveNextAttendanceVersion', () => {
  it('uses server version when returned as a number', () => {
    expect(resolveNextAttendanceVersion(1, { version: 4 })).toBe(4);
  });

  it('increments previous version when server version is missing', () => {
    expect(resolveNextAttendanceVersion(2, null)).toBe(3);
    expect(resolveNextAttendanceVersion(2, undefined)).toBe(3);
  });
});

describe('saveAndLockSessionAttendance', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('updates version after save even when lock fails so retries do not send stale version', async () => {
    const updateSpy = vi
      .spyOn(attendanceService, 'updateAttendance')
      .mockResolvedValue(makeSheet(2));
    const lockSpy = vi
      .spyOn(attendanceService, 'lockAttendance')
      .mockRejectedValue(new Error('Network error'));
    const onVersionUpdated = vi.fn();

    await expect(
      saveAndLockSessionAttendance(
        '10',
        1,
        [{ studentId: 101, status: 'PRESENT' }],
        onVersionUpdated
      )
    ).rejects.toThrow('Network error');

    expect(updateSpy).toHaveBeenCalledWith('10', 1, [{ studentId: 101, status: 'PRESENT' }]);
    expect(onVersionUpdated).toHaveBeenCalledWith(2);
    expect(lockSpy).toHaveBeenCalledWith('10');
  });

  it('updates version and completes lock when both requests succeed', async () => {
    vi.spyOn(attendanceService, 'updateAttendance').mockResolvedValue(makeSheet(3));
    const lockSpy = vi.spyOn(attendanceService, 'lockAttendance').mockResolvedValue();
    const onVersionUpdated = vi.fn();

    await saveAndLockSessionAttendance(
      '10',
      2,
      [{ studentId: 101, status: 'LATE' }],
      onVersionUpdated
    );

    expect(onVersionUpdated).toHaveBeenCalledWith(3);
    expect(lockSpy).toHaveBeenCalledWith('10');
  });
});
