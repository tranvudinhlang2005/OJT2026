import { test, expect } from '@playwright/test';
import {
  setupDefaultMocks,
  injectSession,
  createVietnamIsoString,
  ADMIN_USER,
  INSTRUCTOR_USER,
} from './helpers/mockApi';

test.describe('Classes & Sessions Management Suite', () => {
  test.beforeEach(async ({ page }) => {
    await injectSession(page, ADMIN_USER);
    await setupDefaultMocks(page, ADMIN_USER);
  });

  test('Hiển thị danh sách lớp học và các thông số sức chứa', async ({ page }) => {
    await page.goto('/admin/classes');

    await expect(page.getByRole('heading', { name: 'Quản lý Lớp & Lịch học' })).toBeVisible();
    await expect(page.getByText('INT3110.O21').first()).toBeVisible();
    await expect(page.getByText('35 / 40').first()).toBeVisible();
  });

  test('Mở modal tạo/sửa lớp học và tự động nạp chính sách điểm chỉ đọc theo môn học', async ({ page }) => {
    await page.route('**/api/v1/courses**', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            items: [
              {
                id: 1,
                code: 'INT3110',
                name: 'Cơ sở dữ liệu nâng cao',
                credits: 3,
                durationHours: 45,
                minAttendancePct: 80.0,
                passScore: 5.0,
                midtermWeight: 0.3,
                finalWeight: 0.7,
                isActive: true,
              },
              {
                id: 2,
                code: 'INT3306',
                name: 'Phát triển ứng dụng Web',
                credits: 3,
                durationHours: 45,
                minAttendancePct: 75.0,
                passScore: 6.5,
                midtermWeight: 0.4,
                finalWeight: 0.6,
                isActive: true,
              },
            ],
            page: 0,
            size: 100,
            totalElements: 2,
            totalPages: 1,
          }),
        });
      } else {
        await route.fallback();
      }
    });

    await page.route('**/api/v1/classes**', async (route) => {
      if (route.request().method() === 'GET' && !route.request().url().includes('/sessions')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            items: [
              {
                id: 101,
                classCode: 'INT3110.O21',
                courseId: 1,
                courseCode: 'INT3110',
                courseName: 'Cơ sở dữ liệu nâng cao',
                semester: 'Học kỳ II (2026 - 2027)',
                startDate: '2026-02-01',
                endDate: '2026-06-01',
                instructorId: null,
                instructorName: null,
                maxCapacity: 40,
                enrolledCount: 0,
                availableSeats: 40,
                isFull: false,
                status: 'DRAFT',
                cancelDeadline: '2026-02-15T23:59:59Z',
                cancelReason: null,
                minAttendancePct: 85.0,
                passScore: 5.5,
                midtermWeight: 0.35,
                finalWeight: 0.65,
                gradingStatus: 'DRAFT',
              },
            ],
            page: 0,
            size: 20,
            totalElements: 1,
            totalPages: 1,
          }),
        });
      } else {
        await route.fallback();
      }
    });

    await page.goto('/admin/classes');

    const createBtn = page.getByRole('button', { name: 'Tạo lớp học mới' });
    await expect(createBtn).toBeVisible({ timeout: 15000 });
    await createBtn.click();
    await expect(page.getByText('Tạo lớp học phần mới')).toBeVisible();

    const policyHeading = page.getByRole('heading', { name: 'Quy tắc đánh giá & Điểm số' });
    const policyInputs = policyHeading.locator('..').locator('input[type="number"]');

    const courseSelect = page.locator('form select').first();
    await courseSelect.selectOption('1');
    await expect(page.locator('input[value*="INT3110"]')).toBeVisible();
    await expect(policyInputs).toHaveCount(4);
    for (let i = 0; i < 4; i++) {
      await expect(policyInputs.nth(i)).toBeDisabled();
    }
    await expect(policyInputs.nth(0)).toHaveValue('80');
    await expect(policyInputs.nth(1)).toHaveValue('5');
    await expect(policyInputs.nth(2)).toHaveValue('0.3');
    await expect(policyInputs.nth(3)).toHaveValue('0.7');

    await courseSelect.selectOption('2');
    for (let i = 0; i < 4; i++) {
      await expect(policyInputs.nth(i)).toBeDisabled();
    }
    await expect(policyInputs.nth(0)).toHaveValue('75');
    await expect(policyInputs.nth(1)).toHaveValue('6.5');
    await expect(policyInputs.nth(2)).toHaveValue('0.4');
    await expect(policyInputs.nth(3)).toHaveValue('0.6');

    await page.getByRole('button', { name: 'Hủy bỏ' }).click();

    await page.getByTitle('Sửa thông tin lớp').first().click();
    await expect(page.getByText(/Chỉnh sửa lớp INT3110\.O21/i)).toBeVisible();
    await expect(policyInputs).toHaveCount(4);
    for (let i = 0; i < 4; i++) {
      await expect(policyInputs.nth(i)).toBeDisabled();
    }
    await expect(policyInputs.nth(0)).toHaveValue('85');
    await expect(policyInputs.nth(1)).toHaveValue('5.5');
    await expect(policyInputs.nth(2)).toHaveValue('0.35');
    await expect(policyInputs.nth(3)).toHaveValue('0.65');
  });

  test('Gán giảng viên cho lớp học (PUT /classes/{id}/instructor)', async ({ page }) => {
    let putInstructorCalled = false;
    await page.route('**/api/v1/classes**', async (route) => {
      if (route.request().method() === 'GET' && !route.request().url().includes('/sessions')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            items: [
              {
                id: 101,
                classCode: 'INT3110.O21',
                courseId: 1,
                courseCode: 'INT3110',
                courseName: 'Cơ sở dữ liệu nâng cao',
                semester: 'Học kỳ II (2026 - 2027)',
                startDate: '2026-02-01',
                endDate: '2026-06-01',
                instructorId: null,
                instructorName: null,
                maxCapacity: 40,
                enrolledCount: 0,
                availableSeats: 40,
                isFull: false,
                status: 'DRAFT',
                cancelDeadline: '2026-02-15T23:59:59Z',
                cancelReason: null,
                minAttendancePct: 80.0,
                passScore: 5.0,
                midtermWeight: 0.3,
                finalWeight: 0.7,
                gradingStatus: 'DRAFT',
              },
            ],
            page: 0,
            size: 10,
            totalElements: 1,
            totalPages: 1,
          }),
        });
      } else {
        await route.fallback();
      }
    });

    await page.route('**/api/v1/classes/**/instructor', async (route) => {
      if (route.request().method() === 'PUT') {
        putInstructorCalled = true;
        const body = route.request().postDataJSON();
        expect(body.instructorId).toBeDefined();
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: 101,
            classCode: 'INT3110.O21',
            instructorId: body.instructorId,
            instructorName: 'Nguyễn Văn Giảng',
            status: 'OPEN',
          }),
        });
      } else {
        await route.fallback();
      }
    });

    await page.goto('/admin/classes');

    const assignBtn = page.getByTitle('Phân công giảng viên').first();
    await expect(assignBtn).toBeVisible({ timeout: 15000 });
    await assignBtn.click();

    await expect(page.getByRole('heading', { name: 'Phân công Giảng viên' })).toBeVisible();
    await expect(page.getByText('Chưa phân công (Gán sau)')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Xác nhận phân công' })).toBeDisabled();

    await page.getByText('Nguyễn Văn Giảng').click();

    await expect(page.getByRole('button', { name: 'Xác nhận phân công' })).toBeEnabled();
    await page.getByRole('button', { name: 'Xác nhận phân công' }).click();
    await expect(page.getByRole('heading', { name: 'Phân công Giảng viên' })).not.toBeVisible();
    expect(putInstructorCalled).toBeTruthy();
  });

  test('Chặn xác nhận phân công nếu giảng viên hiện tại đang tạm ngừng nhận lớp', async ({ page }) => {
    let submittedInstructorId: number | null = null;
    await page.route('**/api/v1/classes**', async (route) => {
      if (route.request().method() === 'GET' && !route.request().url().includes('/sessions')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            items: [
              {
                id: 101,
                classCode: 'INT3110.O21',
                courseId: 1,
                courseCode: 'INT3110',
                courseName: 'Cơ sở dữ liệu nâng cao',
                semester: 'Học kỳ II (2026 - 2027)',
                startDate: '2026-02-01',
                endDate: '2026-06-01',
                instructorId: 1,
                instructorName: 'Giảng viên Tạm Ngừng',
                maxCapacity: 40,
                enrolledCount: 0,
                availableSeats: 40,
                isFull: false,
                status: 'DRAFT',
                cancelDeadline: '2026-02-15T23:59:59Z',
                cancelReason: null,
                minAttendancePct: 80.0,
                passScore: 5.0,
                midtermWeight: 0.3,
                finalWeight: 0.7,
                gradingStatus: 'DRAFT',
              },
            ],
            page: 0,
            size: 20,
            totalElements: 1,
            totalPages: 1,
          }),
        });
      } else {
        await route.fallback();
      }
    });

    await page.route('**/api/v1/instructors**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [
            {
              id: 1,
              instructorCode: 'GV001',
              fullName: 'Giảng viên Tạm Ngừng',
              department: 'Khoa CNTT',
              isActive: false,
            },
            {
              id: 2,
              instructorCode: 'GV002',
              fullName: 'Trần Thị Active',
              department: 'Khoa CNTT',
              isActive: true,
            },
          ],
          page: 0,
          size: 100,
          totalElements: 2,
          totalPages: 1,
        }),
      });
    });

    await page.route('**/api/v1/classes/**/instructor', async (route) => {
      if (route.request().method() === 'PUT') {
        submittedInstructorId = route.request().postDataJSON().instructorId;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: 101,
            classCode: 'INT3110.O21',
            instructorId: submittedInstructorId,
            instructorName: 'Trần Thị Active',
            status: 'DRAFT',
          }),
        });
      } else {
        await route.fallback();
      }
    });

    await page.goto('/admin/classes');

    const assignBtn = page.getByTitle('Phân công giảng viên').first();
    await expect(assignBtn).toBeVisible({ timeout: 15000 });
    await assignBtn.click();

    await expect(page.getByText('Tạm ngừng nhận lớp')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Xác nhận phân công' })).toBeDisabled();

    await page.getByText('Trần Thị Active').click();
    await expect(page.getByRole('button', { name: 'Xác nhận phân công' })).toBeEnabled();
    await page.getByRole('button', { name: 'Xác nhận phân công' }).click();
    await expect(page.getByRole('heading', { name: 'Phân công Giảng viên' })).not.toBeVisible();
    expect(submittedInstructorId).toBe(2);
  });

  test('Thay đổi sĩ số lớp học (PATCH /classes/{id}/capacity)', async ({ page }) => {
    let patchCapacityCalled = false;
    await page.route('**/api/v1/classes/**/capacity', async (route) => {
      if (route.request().method() === 'PATCH') {
        patchCapacityCalled = true;
        const body = route.request().postDataJSON();
        expect(body.maxCapacity).toBe(50);
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: 101,
            classCode: 'INT3110.O21',
            maxCapacity: 50,
            status: 'OPEN',
          }),
        });
      } else {
        await route.fallback();
      }
    });

    await page.goto('/admin/classes');

    const capacityBtn = page.getByTitle('Điều chỉnh sĩ số tối đa').first();
    await expect(capacityBtn).toBeVisible();
    await capacityBtn.click();

    await expect(page.getByText('Điều chỉnh Sĩ số Lớp')).toBeVisible();

    const capacityInput = page.locator('input[type="number"]').first();
    await capacityInput.fill('50');
    await page.getByRole('button', { name: 'Lưu sĩ số mới' }).click();

    await expect(page.getByText('Điều chỉnh Sĩ số Lớp')).not.toBeVisible();
    expect(patchCapacityCalled).toBeTruthy();
  });

  test('Giảng viên thực hiện điểm danh buổi học và khóa điểm danh', async ({ page }) => {
    await injectSession(page, INSTRUCTOR_USER);
    await setupDefaultMocks(page, INSTRUCTOR_USER);

    await page.goto('/teacher/schedule');
    await expect(page.getByText('SE101.O21').first()).toBeVisible();

    const attendanceBtn = page.getByRole('button', { name: 'Điểm danh ca này' }).first();
    await expect(attendanceBtn).toBeVisible();
    await attendanceBtn.click();

    await expect(page.getByText(/Điểm danh: SE101.O21/i)).toBeVisible();

    await page.getByRole('button', { name: 'Lưu điểm danh buổi học' }).click();
    await expect(page.getByText(/Điểm danh: SE101.O21/i)).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Xem / Sửa điểm danh' }).first()).toBeVisible();
    await expect(page.getByText('Đã điểm danh').first()).toBeVisible();
  });

  test('Giảng viên lưu điểm danh buổi học và tải lại trang vẫn giữ trạng thái Đã điểm danh', async ({ page }) => {
    await injectSession(page, INSTRUCTOR_USER);
    await setupDefaultMocks(page, INSTRUCTOR_USER);

    let saved = false;
    await page.route('**/api/v1/sessions/**/attendance', async (route) => {
      if (route.request().method() === 'PUT') {
        saved = true;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          sessionId: 201,
          classId: 101,
          classCode: 'INT3110.O21',
          sessionDate: '2026-03-01',
          startTime: '08:00:00',
          endTime: '11:30:00',
          attendanceLocked: false,
          version: saved ? 1 : 0,
          unlockReason: null,
          items: [
            {
              studentId: 3,
              studentCode: 'SV2026001',
              fullName: 'Trần Văn Sinh',
              enrollmentStatus: 'ENROLLED',
              status: saved ? 'PRESENT' : null,
              remarks: null,
              markedAt: saved ? createVietnamIsoString(2026, 3, 1, 9, 0) : null,
            },
          ],
        }),
      });
    });

    await page.goto('/teacher/schedule');
    const targetCard = page.locator('div.rounded-xl', { hasText: 'INT3110.O21' }).first();
    await expect(targetCard).toBeVisible();

    await targetCard.getByRole('button', { name: 'Điểm danh ca này' }).click();
    await page.getByRole('button', { name: 'Lưu điểm danh buổi học' }).click();

    await expect(targetCard.getByText('Đã điểm danh')).toBeVisible();
    await expect(targetCard.getByRole('button', { name: 'Xem / Sửa điểm danh' })).toBeVisible();

    await page.reload();
    const reloadedCard = page.locator('div.rounded-xl', { hasText: 'INT3110.O21' }).first();
    await expect(reloadedCard.getByText('Đã điểm danh')).toBeVisible();
    await expect(reloadedCard.getByRole('button', { name: 'Xem / Sửa điểm danh' })).toBeVisible();
  });

  test('Giảng viên xem buổi học đã khóa điểm danh và thoát modal thì lịch hiển thị Đã điểm danh', async ({ page }) => {
    await injectSession(page, INSTRUCTOR_USER);
    await setupDefaultMocks(page, INSTRUCTOR_USER);

    await page.route('**/api/v1/sessions/**/attendance', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          sessionId: 201,
          classId: 101,
          classCode: 'INT3110.O21',
          sessionDate: '2026-03-01',
          startTime: '08:00:00',
          endTime: '11:30:00',
          attendanceLocked: true,
          lockedAt: createVietnamIsoString(2026, 3, 1, 11, 30),
          version: 1,
          items: [
            {
              studentId: 1,
              studentCode: 'SV001',
              fullName: 'Nguyen Van A',
              enrollmentStatus: 'ENROLLED',
              status: 'PRESENT',
            },
          ],
        }),
      });
    });

    await page.goto('/teacher/schedule');
    await expect(page.getByText('INT3110.O21').first()).toBeVisible();

    const attendanceBtn = page.getByRole('button', { name: /Điểm danh ca này|Xem \/ Sửa điểm danh/ }).last();
    await attendanceBtn.click();

    await expect(page.getByText('Đã khóa điểm danh lúc 01/03/2026 11:30')).toBeVisible();
    await page.getByRole('button', { name: 'Đóng' }).click();

    await expect(page.getByText('Đã khóa điểm danh')).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Xem / Sửa điểm danh' }).last()).toBeVisible();
  });

  test('Giảng viên gặp 409 VERSION_CONFLICT khi lưu điểm danh được nhắc tải lại trang', async ({ page }) => {
    await injectSession(page, INSTRUCTOR_USER);
    await setupDefaultMocks(page, INSTRUCTOR_USER);

    await page.route('**/api/v1/sessions/**/attendance', async (route) => {
      if (route.request().method() === 'PUT') {
        await route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({
            code: 'VERSION_CONFLICT',
            message: 'Version conflict',
          }),
        });
        return;
      }
      await route.fallback();
    });

    await page.goto('/teacher/schedule');
    await page.getByRole('button', { name: 'Điểm danh ca này' }).first().click();
    await page.getByRole('button', { name: 'Lưu điểm danh buổi học' }).click();

    await expect(page.getByText(/tải lại trang/i)).toBeVisible();
  });

  test('Quản trị viên mở khóa điểm danh buổi học kèm lý do (POST /sessions/{id}/unlock)', async ({ page }) => {
    await page.route('**/api/v1/classes/**/sessions', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 201,
            classId: 101,
            sessionDate: '2026-03-01',
            startTime: '08:00:00',
            endTime: '11:30:00',
            roomId: 1,
            roomCode: 'A1-201',
            topic: 'Giới thiệu môn học & Kiến trúc CSDL',
            attendanceLocked: true,
          },
        ]),
      });
    });

    let unlockCalled = false;
    await page.route('**/api/v1/sessions/**/unlock', async (route) => {
      if (route.request().method() === 'POST') {
        unlockCalled = true;
        const body = route.request().postDataJSON();
        expect(body.reason).toBe('Cập nhật bổ sung sinh viên có phép');
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true }),
        });
      } else {
        await route.fallback();
      }
    });

    await page.goto('/admin/classes');

    const detailBtn = page.getByTitle('Xem chi tiết & lịch học').first();
    await expect(detailBtn).toBeVisible();
    await detailBtn.click();

    const unlockBtn = page.getByTitle('Mở khóa để giảng viên sửa điểm danh').first();
    await expect(unlockBtn).toBeVisible();
    await unlockBtn.click();

    await expect(page.getByRole('heading', { name: 'Mở khóa Điểm danh' })).toBeVisible();

    const reasonInput = page.locator('textarea').first();
    await reasonInput.fill('Cập nhật bổ sung sinh viên có phép');
    await page.getByRole('button', { name: 'Xác nhận Mở khóa' }).click();

    await expect(page.getByRole('heading', { name: 'Mở khóa Điểm danh' })).not.toBeVisible();
    expect(unlockCalled).toBeTruthy();
  });
});
