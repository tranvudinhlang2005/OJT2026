import fs from 'node:fs';
import path from 'node:path';
import { spawn, execSync } from 'node:child_process';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const FE_DIR = path.resolve(REPO_ROOT, 'FE');
const PID_FILE = path.resolve(REPO_ROOT, '.verification-server.pid');
const ARTIFACTS_ROOT = path.resolve(REPO_ROOT, 'artifacts', 'verification');

async function isPortResponding(port = 5173) {
  return new Promise((resolve) => {
    const req = http.get(`http://localhost:${port}/`, { timeout: 2000 }, (res) => {
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on('error', () => {
      // Try 127.0.0.1 fallback
      const req2 = http.get(`http://127.0.0.1:${port}/`, { timeout: 2000 }, (res2) => {
        resolve(res2.statusCode >= 200 && res2.statusCode < 500);
      });
      req2.on('error', () => resolve(false));
      req2.on('timeout', () => {
        req2.destroy();
        resolve(false);
      });
    });
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForServer(port = 5173, maxTries = 30) {
  for (let i = 0; i < maxTries; i++) {
    const ok = await isPortResponding(port);
    if (ok) return true;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

async function doctor() {
  console.log('[DOCTOR] Checking Course Management verification prerequisites...');
  let healthy = true;

  const nodeVer = process.version;
  console.log(`[DOCTOR] Node.js version: ${nodeVer} (OK)`);

  if (!fs.existsSync(FE_DIR)) {
    console.error(`[DOCTOR] ERROR: Frontend directory not found at ${FE_DIR}`);
    healthy = false;
  }

  const nodeModulesDir = path.resolve(FE_DIR, 'node_modules');
  if (!fs.existsSync(nodeModulesDir)) {
    console.error(`[DOCTOR] ERROR: Frontend dependencies missing. Run npm install in FE/`);
    healthy = false;
  } else {
    console.log('[DOCTOR] Frontend dependencies: OK (FE/node_modules present)');
  }

  try {
    console.log('[DOCTOR] Checking TypeScript build...');
    execSync('npx tsc -b', { cwd: FE_DIR, stdio: 'pipe' });
    console.log('[DOCTOR] TypeScript build: OK (no compiler errors)');
  } catch (err) {
    console.error('[DOCTOR] ERROR: TypeScript build failed:\n' + err.stdout?.toString());
    healthy = false;
  }

  const serverUp = await isPortResponding(5173);
  if (serverUp) {
    console.log('[DOCTOR] Dev server: Active on http://localhost:5173 (Ready to drive)');
  } else {
    console.log('[DOCTOR] Dev server: Inactive on port 5173 (Launch required or Playwright will auto-spawn)');
  }

  if (healthy) {
    console.log('[DOCTOR] Result: HEALTHY. Instance is ready for verification.');
    process.exit(0);
  } else {
    console.error('[DOCTOR] Result: UNHEALTHY. See errors above.');
    process.exit(1);
  }
}

async function launch() {
  console.log('[LAUNCH] Checking if server is already running...');
  const alreadyUp = await isPortResponding(5173);
  if (alreadyUp) {
    console.log('[LAUNCH] Dev server already listening at http://localhost:5173');
    return;
  }

  console.log('[LAUNCH] Starting Vite dev server on port 5173...');
  const viteBin = path.resolve(FE_DIR, 'node_modules', 'vite', 'bin', 'vite.js');
  const devProcess = spawn(process.execPath, [viteBin, '--port', '5173'], {
    cwd: FE_DIR,
    stdio: 'ignore',
    detached: true,
  });
  devProcess.unref();

  if (devProcess.pid) {
    fs.writeFileSync(PID_FILE, String(devProcess.pid), 'utf-8');
    console.log(`[LAUNCH] Dev server process started with PID ${devProcess.pid}`);
  }

  const ready = await waitForServer(5173, 30);
  if (ready) {
    console.log('[LAUNCH] Dev server is ready at http://localhost:5173');
  } else {
    console.error('[LAUNCH] Timed out waiting for Vite dev server on http://localhost:5173');
    process.exit(1);
  }
}

async function cleanup() {
  console.log('[CLEANUP] Cleaning up verification processes...');
  if (fs.existsSync(PID_FILE)) {
    try {
      const pid = fs.readFileSync(PID_FILE, 'utf-8').trim();
      if (pid) {
        console.log(`[CLEANUP] Killing server process tree with PID ${pid}...`);
        try {
          execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' });
        } catch {
          // ignore if already exited
        }
      }
      fs.unlinkSync(PID_FILE);
    } catch (e) {
      console.warn(`[CLEANUP] Could not kill PID: ${e.message}`);
    }
  }

  // Also check if any rogue vite node process listening on 5173
  try {
    const netstatOut = execSync('netstat -ano | findstr :5173', { stdio: 'pipe' }).toString();
    const lines = netstatOut.trim().split('\n');
    for (const line of lines) {
      const parts = line.trim().split(/\s+/);
      const pid = parts[parts.length - 1];
      if (pid && pid !== '0' && pid !== String(process.pid)) {
        try {
          execSync(`taskkill /PID ${pid} /F`, { stdio: 'ignore' });
        } catch {}
      }
    }
  } catch {}

  console.log('[CLEANUP] Processes stopped. Proof artifacts in artifacts/verification/ remain intact.');
}

async function drive(featureName) {
  if (!featureName) {
    console.error('[DRIVE] Feature name required. Examples: auth-and-routing, admin-dashboard, courses-and-rooms, admin-classes, admin-users, admin-approvals, teacher-workflow, student-portal');
    process.exit(1);
  }

  const featureDir = path.resolve(ARTIFACTS_ROOT, featureName);
  fs.mkdirSync(featureDir, { recursive: true });

  console.log(`[DRIVE] Driving feature '${featureName}'...`);
  console.log(`[DRIVE] Evidence will be stored at: ${featureDir}`);

  const playwrightPath = path.resolve(FE_DIR, 'node_modules', '@playwright', 'test', 'index.js');
  const { pathToFileURL } = await import('node:url');
  const pw = await import(pathToFileURL(playwrightPath).href);
  const chromium = pw.chromium || pw.default?.chromium;

  // We ensure dev server is up
  await launch();

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();

  const summary = {
    feature: featureName,
    timestamp: new Date().toISOString(),
    steps: [],
    success: false,
  };

  const todayIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

  try {
    if (featureName === 'auth-and-routing') {
      let authenticated = false;

      await page.route('**/api/v1/auth/csrf', (route) => {
        route.fulfill({
          status: 204,
          headers: { 'Set-Cookie': 'XSRF-TOKEN=test-csrf-token; Path=/' },
        });
      });

      await page.route('**/api/v1/auth/me', (route) => {
        if (!authenticated) {
          route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Unauthorized' }) });
          return;
        }
        route.fulfill({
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

      await page.route('**/api/v1/auth/login', (route) => {
        authenticated = true;
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            userId: 1,
            fullName: 'Admin Đào tạo',
            role: 'TRAINING_ADMIN',
            email: 'admin@edu.vn',
            username: 'admin',
          }),
        });
      });

      await page.route('**/api/v1/dashboard/summary**', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            classCountsByStatus: {
              DRAFT: 1,
              OPEN: 4,
              IN_PROGRESS: 6,
              CLOSED: 2,
              CANCELLED: 0,
            },
            totalEnrollments: 180,
            fillRate: 85.0,
            completionRate: 90.0,
            averageAttendanceRate: 92.5,
          }),
        });
      });

      await page.route('**/api/v1/dashboard/classes**', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ items: [], totalElements: 0, totalPages: 1, page: 0, size: 10 }),
        });
      });

      await page.route('**/api/v1/dashboard/semesters', (route) => {
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(['2026-HK1']) });
      });

      await page.route('**/api/v1/courses**', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ items: [], totalElements: 0, totalPages: 1, page: 0, size: 100 }),
        });
      });

      await page.route('**/api/v1/dashboard/security-alerts**', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            from: '',
            to: '',
            counts: { LOGIN_FAILED: 0, ACCOUNT_LOCKED: 0, ACCESS_DENIED: 0 },
            recentEvents: [],
          }),
        });
      });

      await page.route('**/api/v1/audit/grade-logs**', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ items: [], totalElements: 0, totalPages: 1, page: 0, size: 20 }),
        });
      });

      console.log('  -> Step 1: Navigating to /login');
      await page.goto('http://localhost:5173/login', { waitUntil: 'networkidle' });
      await page.screenshot({ path: path.join(featureDir, '01-login-screen.png') });
      summary.steps.push({ step: 'Open Login', url: page.url(), status: 'OK' });

      const userInput = page.locator('input[placeholder="vd: seed.manager01"]');
      const passInput = page.locator('input[placeholder="••••••••"]');
      const loginBtn = page.getByRole('button', { name: 'Đăng nhập vào hệ thống' });

      await userInput.waitFor({ state: 'visible' });
      await passInput.waitFor({ state: 'visible' });
      await loginBtn.waitFor({ state: 'visible' });

      console.log('  -> Step 2: Logging in as Admin');
      await userInput.fill('admin');
      await passInput.fill('Demo@123');
      await loginBtn.click();

      console.log('  -> Step 3: Verifying redirect to /admin');
      await page.waitForURL('**/admin**', { timeout: 10000 });
      const heading = page.getByRole('heading', { name: /Tổng quan hệ thống/i });
      await heading.waitFor({ state: 'visible' });
      await page.getByText('85.0%').waitFor({ state: 'visible' });

      const bodyText = await page.locator('body').innerText();
      if (bodyText.includes('NaN')) {
        throw new Error('Rendered dashboard contains NaN values');
      }

      await page.screenshot({ path: path.join(featureDir, '02-admin-dashboard.png') });
      summary.steps.push({ step: 'Admin Dashboard Redirect', url: page.url(), status: 'OK' });

      const ariaSnapshot = await page.locator('main').ariaSnapshot();
      fs.writeFileSync(path.join(featureDir, 'dashboard-aria.txt'), ariaSnapshot, 'utf-8');

      summary.success = true;
      console.log(`[DRIVE] Feature '${featureName}' driven successfully! Evidence captured.`);
    } else if (featureName === 'courses-and-rooms') {
      await page.route('**/api/v1/auth/csrf', (route) => {
        route.fulfill({
          status: 204,
          headers: { 'Set-Cookie': 'XSRF-TOKEN=test-csrf-token; Path=/' },
        });
      });

      await page.route('**/api/v1/auth/me', (route) => {
        route.fulfill({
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

      await page.route('**/api/v1/courses**', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            items: [
              {
                id: 1,
                code: 'CS101',
                name: 'Cơ sở dữ liệu nâng cao',
                credits: 3,
                durationHours: 45,
                minAttendancePct: 80,
                passScore: 5.0,
                midtermWeight: 0.4,
                finalWeight: 0.6,
                isActive: true,
              },
            ],
            totalElements: 1,
            totalPages: 1,
            page: 0,
            size: 10,
          }),
        });
      });

      await page.route('**/api/v1/rooms**', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            items: [
              { id: 101, code: 'A1-201', capacity: 40, isActive: true },
              { id: 102, code: 'B2-305', capacity: 60, isActive: true },
            ],
            totalElements: 2,
            totalPages: 1,
            page: 0,
            size: 10,
          }),
        });
      });

      console.log('  -> Step 1: Navigating to /admin/courses-rooms');
      await page.goto('http://localhost:5173/admin/courses-rooms', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: 'Quản lý Khóa học & Phòng học' }).waitFor({ state: 'visible' });
      await page.getByText('Cơ sở dữ liệu nâng cao').waitFor({ state: 'visible' });
      const coursesText = await page.locator('main').innerText();
      if (coursesText.includes('NaN')) {
        throw new Error('Courses table contains NaN values');
      }
      await page.screenshot({ path: path.join(featureDir, '01-courses-tab.png') });
      summary.steps.push({ step: 'Open Courses Tab', url: page.url(), status: 'OK' });

      console.log('  -> Step 2: Switching to Classrooms tab');
      const roomsTab = page.getByRole('button', { name: /danh mục phòng học/i });
      await roomsTab.click();
      await page.getByText('A1-201').waitFor({ state: 'visible' });
      await page.getByText('B2-305').waitFor({ state: 'visible' });
      await page.screenshot({ path: path.join(featureDir, '02-rooms-tab.png') });
      summary.steps.push({ step: 'Switch to Classrooms Tab', url: page.url(), status: 'OK' });

      const text = await page.locator('main').ariaSnapshot();
      fs.writeFileSync(path.join(featureDir, 'courses-rooms.txt'), text, 'utf-8');

      summary.success = true;
      console.log(`[DRIVE] Feature '${featureName}' driven successfully! Evidence captured.`);
    } else if (featureName === 'admin-dashboard') {
      await page.route('**/api/v1/auth/csrf', (route) => {
        route.fulfill({
          status: 204,
          headers: { 'Set-Cookie': 'XSRF-TOKEN=test-csrf-token; Path=/' },
        });
      });

      await page.route('**/api/v1/auth/me', (route) => {
        route.fulfill({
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

      await page.route('**/api/v1/dashboard/summary**', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            classCountsByStatus: {
              DRAFT: 1,
              OPEN: 4,
              IN_PROGRESS: 6,
              CLOSED: 2,
              CANCELLED: 0,
            },
            totalEnrollments: 180,
            fillRate: 85.0,
            completionRate: 90.0,
            averageAttendanceRate: 92.5,
          }),
        });
      });

      await page.route('**/api/v1/dashboard/classes**', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            items: [],
            totalElements: 0,
            totalPages: 1,
            page: 0,
            size: 10,
          }),
        });
      });

      await page.route('**/api/v1/dashboard/semesters', (route) => {
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(['2026-HK1']) });
      });

      await page.route('**/api/v1/courses**', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ items: [], totalElements: 0, totalPages: 1, page: 0, size: 100 }),
        });
      });

      await page.route('**/api/v1/dashboard/security-alerts**', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            from: '',
            to: '',
            counts: { LOGIN_FAILED: 2, ACCOUNT_LOCKED: 0, ACCESS_DENIED: 1 },
            recentEvents: [],
          }),
        });
      });

      await page.route('**/api/v1/audit/grade-logs**', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ items: [], totalElements: 0, totalPages: 1, page: 0, size: 20 }),
        });
      });

      console.log('  -> Step 1: Navigating to /admin');
      await page.goto('http://localhost:5173/admin', { waitUntil: 'networkidle' });
      const heading = page.getByRole('heading', { name: /Tổng quan hệ thống/i });
      await heading.waitFor({ state: 'visible' });
      await page.getByText('Tỷ lệ lấp đầy').first().waitFor({ state: 'visible' });
      await page.getByText('85.0%').waitFor({ state: 'visible' });
      await page.getByText('Giám sát & Cảnh báo an ninh').waitFor({ state: 'visible' });

      await page.screenshot({ path: path.join(featureDir, '01-overview.png') });
      summary.steps.push({ step: 'Open Admin Dashboard', url: page.url(), status: 'OK' });

      const ariaSnapshot = await page.locator('main').ariaSnapshot();
      fs.writeFileSync(path.join(featureDir, 'dashboard-aria.txt'), ariaSnapshot, 'utf-8');

      console.log('  -> Step 2: Switching to Audit tab');
      await page.getByRole('button', { name: /Nhật ký sửa điểm/i }).click();
      await page.getByText('Nhật ký kiểm toán chỉnh sửa điểm').waitFor({ state: 'visible' });
      await page.screenshot({ path: path.join(featureDir, '02-audit-tab.png') });
      summary.steps.push({ step: 'Open Audit Tab', url: page.url(), status: 'OK' });

      summary.success = true;
      console.log(`[DRIVE] Feature '${featureName}' driven successfully! Evidence captured.`);
    } else if (featureName === 'teacher-workflow') {
      await page.route('**/api/v1/auth/csrf', (route) => {
        route.fulfill({
          status: 204,
          headers: { 'Set-Cookie': 'XSRF-TOKEN=test-csrf-token; Path=/' },
        });
      });

      await page.route('**/api/v1/auth/me', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            userId: 2,
            fullName: 'Giảng viên Mẫu',
            role: 'INSTRUCTOR',
            email: 'gv.mau@edu.vn',
          }),
        });
      });

      await page.route('**/api/v1/instructors/me', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: 1,
            instructorCode: 'GV001',
            fullName: 'Giảng viên Mẫu',
            email: 'gv.mau@edu.vn',
            department: 'Khoa CNTT',
            phone: '0912345678',
            isActive: true,
            courses: [{ id: 1, code: 'CS201', name: 'Cơ sở dữ liệu nâng cao' }],
          }),
        });
      });

      await page.route('**/api/v1/me/schedule**', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([
            {
              sessionDate: todayIso,
              startTime: '07:30:00',
              endTime: '09:30:00',
              roomCode: 'A1-201',
              classCode: 'CS201.O21',
              courseName: 'Cơ sở dữ liệu nâng cao',
              topic: 'Thiết kế CSDL quan hệ',
              attendanceLocked: false,
            },
          ]),
        });
      });

      await page.route('**/api/v1/classes**', (route) => {
        const url = route.request().url();
        if (url.includes('/sessions')) {
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify([
              {
                id: 601,
                classId: 101,
                sessionDate: todayIso,
                startTime: '07:30:00',
                endTime: '09:30:00',
                roomId: 1,
                roomCode: 'A1-201',
                topic: 'Thiết kế CSDL quan hệ',
                attendanceLocked: false,
              },
            ]),
          });
          return;
        }
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            items: [
              {
                id: 101,
                classCode: 'CS201.O21',
                courseId: 1,
                courseName: 'Cơ sở dữ liệu nâng cao',
                courseCode: 'CS201',
                semester: '2026-HK1',
                startDate: todayIso,
                endDate: todayIso,
                maxCapacity: 40,
                enrolledCount: 25,
                status: 'IN_PROGRESS',
                cancelDeadline: `${todayIso}T00:00:00Z`,
                minAttendancePct: 80,
                passScore: 5,
                midtermWeight: 0.4,
                finalWeight: 0.6,
                gradingStatus: 'DRAFT',
              },
            ],
            totalElements: 1,
            totalPages: 1,
            page: 0,
            size: 20,
          }),
        });
      });

      await page.route('**/api/v1/sessions/*/attendance', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            sessionId: 601,
            classId: 101,
            classCode: 'CS201.O21',
            sessionDate: todayIso,
            startTime: '07:30:00',
            endTime: '09:30:00',
            attendanceLocked: false,
            version: 0,
            items: [],
          }),
        });
      });

      console.log('  -> Step 1: Navigating to /teacher/schedule');
      await page.goto('http://localhost:5173/teacher/schedule', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: 'Lịch giảng dạy & Điểm danh' }).waitFor({ state: 'visible' });
      await page.getByText('Cơ sở dữ liệu nâng cao').waitFor({ state: 'visible' });
      await page.getByText('A1-201').waitFor({ state: 'visible' });
      await page.screenshot({ path: path.join(featureDir, '01-schedule.png') });
      summary.steps.push({ step: 'Open Teacher Schedule', url: page.url(), status: 'OK' });

      console.log('  -> Step 2: Switching to All Weeks view');
      const allWeeksBtn = page.getByRole('button', { name: 'Tất cả các tuần' });
      await allWeeksBtn.click();
      await page.getByText('Toàn bộ lịch giảng dạy').waitFor({ state: 'visible' });
      await page.screenshot({ path: path.join(featureDir, '02-schedule-all-weeks.png') });
      summary.steps.push({ step: 'Switch to All Weeks View', url: page.url(), status: 'OK' });

      const text = await page.locator('main').ariaSnapshot();
      fs.writeFileSync(path.join(featureDir, 'schedule.txt'), text, 'utf-8');

      console.log('  -> Step 3: Navigating to /teacher/classes');
      await page.goto('http://localhost:5173/teacher/classes', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: 'Lớp học phụ trách' }).waitFor({ state: 'visible' });
      await page.getByText('CS201.O21').first().waitFor({ state: 'visible' });
      await page.screenshot({ path: path.join(featureDir, '03-teacher-classes.png') });
      summary.steps.push({ step: 'Open Teacher Classes', url: page.url(), status: 'OK' });

      console.log('  -> Step 4: Navigating to /teacher/grades');
      await page.goto('http://localhost:5173/teacher/grades', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: 'Quản lý kết quả & Nộp bảng điểm' }).waitFor({ state: 'visible' });
      await page.getByRole('heading', { name: 'Danh sách các lớp học phần' }).waitFor({ state: 'visible' });
      await page.screenshot({ path: path.join(featureDir, '04-teacher-grades.png') });
      summary.steps.push({ step: 'Open Teacher Grades', url: page.url(), status: 'OK' });

      summary.success = true;
      console.log(`[DRIVE] Feature '${featureName}' driven successfully! Evidence captured.`);
    } else if (featureName === 'student-portal') {
      await page.route('**/api/v1/auth/csrf', (route) => {
        route.fulfill({
          status: 204,
          headers: { 'Set-Cookie': 'XSRF-TOKEN=test-csrf-token; Path=/' },
        });
      });

      await page.route('**/api/v1/auth/me', (route) => {
        route.fulfill({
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

      await page.route('**/api/v1/students/me/enrollments**', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            items: [
              {
                enrollmentId: 10,
                classId: 101,
                classCode: 'INT3110.O21',
                courseCode: 'INT3110',
                courseName: 'Cơ sở dữ liệu nâng cao',
                semester: 'Học kỳ II (2026 - 2027)',
                startDate: todayIso,
                endDate: todayIso,
                classStatus: 'OPEN',
                cancelDeadline: `${todayIso}T23:59:59Z`,
                status: 'ENROLLED',
                enrolledAt: `${todayIso}T01:00:00Z`,
              },
            ],
            page: 0,
            size: 20,
            totalElements: 1,
            totalPages: 1,
          }),
        });
      });

      await page.route('**/api/v1/students/me/results**', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            items: [
              {
                classId: 101,
                classCode: 'INT3110.O21',
                courseCode: 'INT3110',
                courseName: 'Cơ sở dữ liệu nâng cao',
                semester: 'Học kỳ II (2026 - 2027)',
                midtermScore: 8.0,
                finalScore: 8.5,
                totalScore: 8.35,
                attendanceRate: 100,
                finalStatus: 'PASSED',
              },
            ],
            page: 0,
            size: 20,
            totalElements: 1,
            totalPages: 1,
          }),
        });
      });

      await page.route('**/api/v1/students/me', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: 3,
            studentCode: 'SV2026001',
            fullName: 'Trần Văn Sinh',
            email: 'sv.tran@edu.vn',
            dateOfBirth: '2004-05-10',
            homeroomClass: 'D22CQCN01',
            status: 'ACTIVE',
          }),
        });
      });

      await page.route('**/api/v1/classes**', (route) => {
        route.fulfill({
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
                startDate: todayIso,
                endDate: todayIso,
                instructorId: 1,
                instructorName: 'Giảng viên Mẫu',
                maxCapacity: 40,
                enrolledCount: 35,
                availableSeats: 5,
                isFull: false,
                status: 'OPEN',
                cancelDeadline: `${todayIso}T23:59:59Z`,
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
      });

      await page.route('**/api/v1/me/schedule**', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([
            {
              sessionDate: todayIso,
              startTime: '07:30:00',
              endTime: '09:30:00',
              roomCode: 'A1-201',
              classCode: 'INT3110.O21',
              courseName: 'Cơ sở dữ liệu nâng cao',
              topic: 'Thiết kế CSDL quan hệ',
              attendanceLocked: false,
            },
          ]),
        });
      });

      console.log('  -> Step 1: Navigating to /student/schedule');
      await page.goto('http://localhost:5173/student/schedule', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: 'Thời khóa biểu cá nhân' }).waitFor({ state: 'visible' });
      await page.getByText('Cơ sở dữ liệu nâng cao').waitFor({ state: 'visible' });
      await page.getByText('A1-201').waitFor({ state: 'visible' });
      await page.screenshot({ path: path.join(featureDir, '01-student-schedule.png') });
      summary.steps.push({ step: 'Open Student Schedule', url: page.url(), status: 'OK' });

      const text = await page.locator('main').ariaSnapshot();
      fs.writeFileSync(path.join(featureDir, 'student-schedule.txt'), text, 'utf-8');

      console.log('  -> Step 2: Navigating to /student/registration');
      await page.goto('http://localhost:5173/student/registration', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: 'Đăng ký lớp học phần trực tuyến' }).waitFor({ state: 'visible' });
      await page.getByText('INT3110.O21').first().waitFor({ state: 'visible' });
      await page.screenshot({ path: path.join(featureDir, '02-student-registration.png') });
      summary.steps.push({ step: 'Open Student Registration', url: page.url(), status: 'OK' });

      console.log('  -> Step 3: Navigating to /student/grades');
      await page.goto('http://localhost:5173/student/grades', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: 'Bảng điểm & Kết quả học tập' }).waitFor({ state: 'visible' });
      await page.getByText('Điểm trung bình (Hệ 10)').waitFor({ state: 'visible' });
      await page.screenshot({ path: path.join(featureDir, '03-student-grades.png') });
      summary.steps.push({ step: 'Open Student Grades', url: page.url(), status: 'OK' });

      console.log('  -> Step 4: Navigating to /student/profile');
      await page.goto('http://localhost:5173/student/profile', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: 'Thông tin học vụ' }).waitFor({ state: 'visible' });
      await page.screenshot({ path: path.join(featureDir, '04-student-profile.png') });
      summary.steps.push({ step: 'Open Student Profile', url: page.url(), status: 'OK' });

      summary.success = true;
      console.log(`[DRIVE] Feature '${featureName}' driven successfully! Evidence captured.`);
    } else if (featureName === 'admin-classes') {
      await page.route('**/api/v1/auth/csrf', (route) => {
        route.fulfill({
          status: 204,
          headers: { 'Set-Cookie': 'XSRF-TOKEN=test-csrf-token; Path=/' },
        });
      });

      await page.route('**/api/v1/auth/me', (route) => {
        route.fulfill({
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

      await page.route('**/api/v1/courses**', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            items: [
              {
                id: 1,
                code: 'INT3110',
                name: 'Cơ sở dữ liệu nâng cao',
                credits: 3,
                minAttendancePct: 80,
                passScore: 5,
                midtermWeight: 0.3,
                finalWeight: 0.7,
                isActive: true,
              },
            ],
            page: 0,
            size: 100,
            totalElements: 1,
            totalPages: 1,
          }),
        });
      });

      await page.route('**/api/v1/instructors**', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            items: [
              {
                id: 1,
                instructorCode: 'GV001',
                fullName: 'Nguyễn Văn Giảng',
                email: 'gv.nguyen@edu.vn',
                isActive: true,
                courses: [{ id: 1, code: 'INT3110', name: 'Cơ sở dữ liệu nâng cao' }],
              },
            ],
            page: 0,
            size: 100,
            totalElements: 1,
            totalPages: 1,
          }),
        });
      });

      await page.route('**/api/v1/rooms**', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            items: [{ id: 1, code: 'A1-201', capacity: 40, isActive: true }],
            page: 0,
            size: 100,
            totalElements: 1,
            totalPages: 1,
          }),
        });
      });

      await page.route('**/api/v1/classes**', (route) => {
        const url = route.request().url();
        if (url.includes('/sessions')) {
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify([
              {
                id: 201,
                classId: 101,
                sessionDate: todayIso,
                startTime: '08:00:00',
                endTime: '11:30:00',
                roomId: 1,
                roomCode: 'A1-201',
                topic: 'Buổi 1',
                attendanceLocked: false,
              },
            ]),
          });
          return;
        }
        if (url.includes('/students')) {
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              items: [
                {
                  enrollmentId: 10,
                  studentId: 3,
                  studentCode: 'SV2026001',
                  fullName: 'Trần Văn Sinh',
                  enrollmentStatus: 'ENROLLED',
                  enrolledAt: `${todayIso}T01:00:00Z`,
                },
              ],
              page: 0,
              size: 100,
              totalElements: 1,
              totalPages: 1,
            }),
          });
          return;
        }
        route.fulfill({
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
                startDate: todayIso,
                endDate: todayIso,
                instructorId: 1,
                instructorName: 'Nguyễn Văn Giảng',
                maxCapacity: 40,
                enrolledCount: 1,
                availableSeats: 39,
                isFull: false,
                status: 'OPEN',
                cancelDeadline: `${todayIso}T23:59:59Z`,
                cancelReason: null,
                minAttendancePct: 80,
                passScore: 5,
                midtermWeight: 0.3,
                finalWeight: 0.7,
                gradingStatus: 'DRAFT',
                startedAt: null,
                createdById: 1,
              },
            ],
            page: 0,
            size: 20,
            totalElements: 1,
            totalPages: 1,
          }),
        });
      });

      console.log('  -> Step 1: Navigating to /admin/classes');
      await page.goto('http://localhost:5173/admin/classes', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: 'Quản lý Lớp & Lịch học' }).waitFor({ state: 'visible' });
      await page.getByText('INT3110.O21').first().waitFor({ state: 'visible' });
      await page.screenshot({ path: path.join(featureDir, '01-classes-list.png') });
      summary.steps.push({ step: 'Open Admin Classes', url: page.url(), status: 'OK' });

      console.log('  -> Step 2: Opening class detail modal');
      await page.getByTitle('Xem chi tiết & lịch học').first().click();
      await page.getByRole('button', { name: /Thời khóa biểu & Buổi học/ }).waitFor({ state: 'visible' });
      await page.getByRole('button', { name: /Thông tin chung & Trọng số/ }).waitFor({ state: 'visible' });
      await page.getByRole('button', { name: /Học viên đăng ký/ }).waitFor({ state: 'visible' });
      await page.screenshot({ path: path.join(featureDir, '02-class-detail.png') });
      summary.steps.push({ step: 'Inspect Class Detail Modal', url: page.url(), status: 'OK' });

      const text = await page.locator('main').ariaSnapshot();
      fs.writeFileSync(path.join(featureDir, 'admin-classes.txt'), text, 'utf-8');

      summary.success = true;
      console.log(`[DRIVE] Feature '${featureName}' driven successfully! Evidence captured.`);
    } else if (featureName === 'admin-users') {
      await page.route('**/api/v1/auth/csrf', (route) => {
        route.fulfill({
          status: 204,
          headers: { 'Set-Cookie': 'XSRF-TOKEN=test-csrf-token; Path=/' },
        });
      });

      await page.route('**/api/v1/auth/me', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            userId: 1,
            username: 'admin',
            fullName: 'Admin Đào tạo',
            role: 'TRAINING_ADMIN',
            email: 'admin@edu.vn',
          }),
        });
      });

      await page.route('**/api/v1/users**', (route) => {
        const url = route.request().url();
        const allUsers = [
          {
            id: 1,
            username: 'admin',
            email: 'admin@edu.vn',
            fullName: 'Admin Đào tạo',
            role: 'TRAINING_ADMIN',
            isActive: true,
            lockedUntil: null,
            createdAt: '2026-01-01T00:00:00Z',
            failedLoginCount: 0,
          },
          {
            id: 2,
            username: 'gv01',
            email: 'gv.nguyen@edu.vn',
            fullName: 'Nguyễn Văn Giảng',
            role: 'INSTRUCTOR',
            isActive: true,
            lockedUntil: null,
            createdAt: '2026-01-01T00:00:00Z',
            failedLoginCount: 0,
          },
        ];
        const items = url.includes('role=INSTRUCTOR')
          ? allUsers.filter((u) => u.role === 'INSTRUCTOR')
          : allUsers;
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            items,
            page: 0,
            size: 20,
            totalElements: items.length,
            totalPages: 1,
          }),
        });
      });

      await page.route('**/api/v1/students**', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ items: [], page: 0, size: 100, totalElements: 0, totalPages: 1 }),
        });
      });

      await page.route('**/api/v1/instructors**', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            items: [
              {
                id: 1,
                userId: 2,
                username: 'gv01',
                fullName: 'Nguyễn Văn Giảng',
                email: 'gv.nguyen@edu.vn',
                instructorCode: 'GV001',
                department: 'Khoa CNTT',
                phone: '0912345678',
                isActive: true,
              },
            ],
            page: 0,
            size: 100,
            totalElements: 1,
            totalPages: 1,
          }),
        });
      });

      await page.route('**/api/v1/courses**', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ items: [], page: 0, size: 100, totalElements: 0, totalPages: 1 }),
        });
      });

      console.log('  -> Step 1: Navigating to /admin/users');
      await page.goto('http://localhost:5173/admin/users', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: 'Quản lý Tài khoản & Hồ sơ' }).waitFor({ state: 'visible' });
      await page.locator('table').getByText('admin@edu.vn').waitFor({ state: 'visible' });
      await page.screenshot({ path: path.join(featureDir, '01-users-list.png') });
      summary.steps.push({ step: 'Open Admin Users', url: page.url(), status: 'OK' });

      console.log('  -> Step 2: Filtering instructors & opening create modal');
      await page.getByRole('button', { name: 'Giảng viên' }).click();
      await page.locator('table').getByText('gv.nguyen@edu.vn').waitFor({ state: 'visible' });
      await page.locator('table').getByText('admin@edu.vn').waitFor({ state: 'hidden' });
      await page.getByRole('button', { name: 'Thêm tài khoản' }).click();
      await page.getByText('Thêm tài khoản người dùng mới').waitFor({ state: 'visible' });
      await page.screenshot({ path: path.join(featureDir, '02-create-user-modal.png') });
      summary.steps.push({ step: 'Open Create User Modal', url: page.url(), status: 'OK' });

      const text = await page.locator('main').ariaSnapshot();
      fs.writeFileSync(path.join(featureDir, 'admin-users.txt'), text, 'utf-8');

      summary.success = true;
      console.log(`[DRIVE] Feature '${featureName}' driven successfully! Evidence captured.`);
    } else if (featureName === 'admin-approvals') {
      await page.route('**/api/v1/auth/csrf', (route) => {
        route.fulfill({
          status: 204,
          headers: { 'Set-Cookie': 'XSRF-TOKEN=test-csrf-token; Path=/' },
        });
      });

      await page.route('**/api/v1/auth/me', (route) => {
        route.fulfill({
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

      await page.route('**/api/v1/dashboard/semesters', (route) => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(['Học kỳ II (2026 - 2027)']),
        });
      });

      const classPayload = {
        id: 101,
        classCode: 'INT3110.O21',
        courseId: 1,
        courseCode: 'INT3110',
        courseName: 'Cơ sở dữ liệu nâng cao',
        semester: 'Học kỳ II (2026 - 2027)',
        startDate: todayIso,
        endDate: todayIso,
        instructorId: 1,
        instructorName: 'Nguyễn Văn Giảng',
        maxCapacity: 40,
        enrolledCount: 1,
        availableSeats: 39,
        isFull: false,
        status: 'IN_PROGRESS',
        cancelDeadline: `${todayIso}T23:59:59Z`,
        cancelReason: null,
        minAttendancePct: 80.0,
        passScore: 5.0,
        midtermWeight: 0.3,
        finalWeight: 0.7,
        gradingStatus: 'SUBMITTED',
        startedAt: null,
        createdById: 1,
        submittedAt: `${todayIso}T03:00:00Z`,
        returnReason: null,
      };

      await page.route('**/api/v1/classes**', (route) => {
        const url = route.request().url();
        if (url.includes('/results')) {
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              classId: 101,
              classCode: 'INT3110.O21',
              gradingStatus: 'SUBMITTED',
              version: 1,
              midtermWeight: 0.3,
              finalWeight: 0.7,
              submittedAt: `${todayIso}T03:00:00Z`,
              confirmedAt: null,
              returnReason: null,
              items: [
                {
                  studentId: 3,
                  studentCode: 'SV2026001',
                  fullName: 'Trần Văn Sinh',
                  enrollmentStatus: 'ENROLLED',
                  midtermScore: 8.0,
                  finalScore: 8.5,
                  totalScore: 8.35,
                  attendanceRate: 100,
                  finalStatus: 'PASSED',
                },
              ],
            }),
          });
          return;
        }
        if (url.includes('/sessions')) {
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify([
              {
                id: 201,
                classId: 101,
                sessionDate: todayIso,
                startTime: '08:00:00',
                endTime: '11:30:00',
                roomId: 1,
                roomCode: 'A1-201',
                topic: 'Buổi 1',
                attendanceLocked: true,
              },
            ]),
          });
          return;
        }
        if (/\/api\/v1\/classes\/\d+$/.test(new URL(url).pathname)) {
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(classPayload),
          });
          return;
        }
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            items: [classPayload],
            page: 0,
            size: 20,
            totalElements: 1,
            totalPages: 1,
          }),
        });
      });

      console.log('  -> Step 1: Navigating to /admin/approvals');
      await page.goto('http://localhost:5173/admin/approvals', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: 'Xét duyệt kết quả' }).waitFor({ state: 'visible' });
      await page.getByText('INT3110.O21').first().waitFor({ state: 'visible' });
      await page.screenshot({ path: path.join(featureDir, '01-approvals-list.png') });
      summary.steps.push({ step: 'Open Admin Approvals', url: page.url(), status: 'OK' });

      console.log('  -> Step 2: Opening grade approval detail modal');
      await page.locator('table').getByRole('button', { name: /xét duyệt/i }).first().click();
      await page.getByRole('heading', { name: /Bảng điểm:/i }).waitFor({ state: 'visible' });
      await page.getByText('Trần Văn Sinh').waitFor({ state: 'visible' });
      const approveBtn = page.getByRole('button', { name: 'Phê duyệt kết quả' });
      await approveBtn.waitFor({ state: 'visible' });
      if (await approveBtn.isDisabled()) {
        throw new Error('Phê duyệt kết quả button should be enabled when sessions are locked and scores are complete');
      }
      await page.screenshot({ path: path.join(featureDir, '02-approval-detail.png') });
      summary.steps.push({ step: 'Inspect Approval Detail Modal', url: page.url(), status: 'OK' });

      const text = await page.locator('main').ariaSnapshot();
      fs.writeFileSync(path.join(featureDir, 'admin-approvals.txt'), text, 'utf-8');

      summary.success = true;
      console.log(`[DRIVE] Feature '${featureName}' driven successfully! Evidence captured.`);
    } else {
      console.log(`[DRIVE] Executing general Playwright spec for: ${featureName}`);
      execSync(`npx playwright test ${featureName}.spec.ts`, { cwd: FE_DIR, stdio: 'inherit' });
      summary.success = true;
    }
  } catch (err) {
    console.error(`[DRIVE] Verification failed: ${err.message}`);
    await page.screenshot({ path: path.join(featureDir, 'error-state.png') }).catch(() => {});
    summary.error = err.message;
    summary.success = false;
  } finally {
    fs.writeFileSync(path.join(featureDir, 'summary.json'), JSON.stringify(summary, null, 2), 'utf-8');
    await browser.close();
  }

  if (!summary.success) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

const command = process.argv[2];
const arg = process.argv[3];

switch (command) {
  case 'doctor':
    await doctor();
    break;
  case 'launch':
    await launch();
    break;
  case 'drive':
    await drive(arg);
    break;
  case 'cleanup':
    await cleanup();
    break;
  default:
    console.log(`Usage: node scripts/control-app.mjs <doctor|launch|drive <feature>|cleanup>`);
    process.exit(1);
}
