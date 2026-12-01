import { test, expect, type Page } from '@playwright/test';
import {
  setupDefaultMocks,
  injectSession,
  ADMIN_USER,
  INSTRUCTOR_USER,
  STUDENT_USER,
  type MockUserSession,
} from './helpers/mockApi';

async function gateAuthMe(page: Page, user?: MockUserSession): Promise<() => void> {
  let releaseMe!: () => void;
  const meGate = new Promise<void>((resolve) => {
    releaseMe = resolve;
  });

  await setupDefaultMocks(page, user);
  await page.route('**/api/v1/auth/me', async (route) => {
    await meGate;
    if (!user) {
      await route.fulfill({ status: 401 });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: Number(user.id),
        fullName: user.name,
        email: user.email,
        role: user.role,
      }),
    });
  });

  return releaseMe;
}

test.describe('Authentication & Authorization Suite', () => {
  test('Hiển thị giao diện đăng nhập đầy đủ các trường', async ({ page }) => {
    await setupDefaultMocks(page);
    await page.goto('/login');

    await expect(page.locator('input[placeholder="vd: seed.manager01"]')).toBeVisible();
    await expect(page.locator('input[placeholder="••••••••"]')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Đăng nhập vào hệ thống' })).toBeVisible();
  });

  test('Đăng nhập thành công với vai trò Quản trị viên (Admin)', async ({ page }) => {
    await setupDefaultMocks(page, ADMIN_USER);

    await page.route('**/api/v1/auth/login', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          userId: 1,
          fullName: 'Admin Đào tạo',
          role: 'TRAINING_ADMIN',
          email: 'admin@edu.vn',
        }),
      });
    });

    await page.goto('/login');
    await page.locator('input[placeholder="vd: seed.manager01"]').fill('admin');
    await page.locator('input[placeholder="••••••••"]').fill('Admin@123456');
    await page.getByRole('button', { name: 'Đăng nhập vào hệ thống' }).click();

    await expect(page).toHaveURL(/\/admin/);
    await expect(page.getByRole('heading', { name: /Tổng quan hệ thống/i })).toBeVisible();
  });

  test('Đăng nhập thành công với vai trò Giảng viên (Instructor)', async ({ page }) => {
    await setupDefaultMocks(page, INSTRUCTOR_USER);

    await page.route('**/api/v1/auth/login', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          userId: 2,
          fullName: 'Nguyễn Văn Giảng',
          role: 'INSTRUCTOR',
          email: 'gv.nguyen@edu.vn',
        }),
      });
    });

    await page.goto('/login');
    await page.locator('input[placeholder="vd: seed.manager01"]').fill('instructor1');
    await page.locator('input[placeholder="••••••••"]').fill('Pass@123456');
    await page.getByRole('button', { name: 'Đăng nhập vào hệ thống' }).click();

    await expect(page).toHaveURL(/\/teacher\/schedule/);
  });

  test('Đăng nhập thành công với vai trò Học viên (Student)', async ({ page }) => {
    await setupDefaultMocks(page, STUDENT_USER);

    await page.route('**/api/v1/auth/login', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          userId: 3,
          fullName: 'Trần Văn Sinh',
          role: 'STUDENT',
          email: 'sv.tran@edu.vn',
        }),
      });
    });

    await page.goto('/login');
    await page.locator('input[placeholder="vd: seed.manager01"]').fill('student1');
    await page.locator('input[placeholder="••••••••"]').fill('Pass@123456');
    await page.getByRole('button', { name: 'Đăng nhập vào hệ thống' }).click();

    await expect(page).toHaveURL(/\/student\/schedule/);
  });

  test('Đăng nhập thất bại khi sai mật khẩu', async ({ page }) => {
    await setupDefaultMocks(page);

    await page.route('**/api/v1/auth/login', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 'BAD_CREDENTIALS',
          message: 'Sai tên đăng nhập hoặc mật khẩu.',
        }),
      });
    });

    await page.goto('/login');
    await page.locator('input[placeholder="vd: seed.manager01"]').fill('wrong_user');
    await page.locator('input[placeholder="••••••••"]').fill('wrong_pass');
    await page.getByRole('button', { name: 'Đăng nhập vào hệ thống' }).click();

    await expect(page.getByText('Sai tên đăng nhập hoặc mật khẩu.').first()).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test('Chặn truy cập trái phép khi chưa đăng nhập và chuyển hướng về /login', async ({ page }) => {
    await setupDefaultMocks(page);
    await page.route('**/api/v1/auth/me', async (route) => {
      await route.fulfill({ status: 401 });
    });
    await page.goto('/admin/users');
    await expect(page).toHaveURL(/\/login/, { timeout: 15000 });
  });

  test('Chặn Học viên cố truy cập trang Quản trị Admin', async ({ page }) => {
    await injectSession(page, STUDENT_USER);
    await setupDefaultMocks(page, STUDENT_USER);

    await page.goto('/admin/users');
    await expect(page).not.toHaveURL(/\/admin\/users/);
  });

  test('Đăng xuất thành công dọn sạch phiên làm việc', async ({ page }) => {
    await injectSession(page, ADMIN_USER);
    await setupDefaultMocks(page, ADMIN_USER);

    await page.route('**/api/v1/auth/logout', async (route) => {
      await route.fulfill({ status: 204 });
    });

    await page.goto('/admin');
    const logoutBtn = page.getByTitle('Đăng xuất');
    await expect(logoutBtn).toBeVisible();
    await logoutBtn.click();

    await expect(page).toHaveURL(/\/login/);
    const token = await page.evaluate(() => localStorage.getItem('token'));
    expect(token).toBeNull();
  });

  test('Chờ xác thực phiên tại trang chủ / rồi điều hướng đúng cổng vai trò', async ({ page }) => {
    const roleCases = [
      {
        user: ADMIN_USER,
        expectedUrl: /\/admin/,
        expectedHeading: /Tổng quan hệ thống/i,
      },
      {
        user: INSTRUCTOR_USER,
        expectedUrl: /\/teacher\/schedule/,
        expectedHeading: 'Lịch giảng dạy & Điểm danh',
      },
      {
        user: STUDENT_USER,
        expectedUrl: /\/student\/schedule/,
        expectedHeading: 'Thời khóa biểu cá nhân',
      },
    ];

    for (const roleCase of roleCases) {
      const releaseMe = await gateAuthMe(page, roleCase.user);

      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await expect(page.getByText('Đang xác thực quyền truy cập...')).toBeVisible({ timeout: 15000 });
      await expect(page).toHaveURL(/\/$/);

      releaseMe();

      await expect(page).toHaveURL(roleCase.expectedUrl, { timeout: 15000 });
      await expect(page.getByRole('heading', { name: roleCase.expectedHeading })).toBeVisible({
        timeout: 15000,
      });
    }
  });

  test('Chờ xác thực phiên tại trang chủ / rồi chuyển về /login khi chưa đăng nhập', async ({ page }) => {
    const releaseMe = await gateAuthMe(page);

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Đang xác thực quyền truy cập...')).toBeVisible({ timeout: 15000 });
    await expect(page).toHaveURL(/\/$/);

    releaseMe();

    await expect(page).toHaveURL(/\/login/, { timeout: 15000 });
    await expect(page.getByRole('button', { name: 'Đăng nhập vào hệ thống' })).toBeVisible();
  });
});
