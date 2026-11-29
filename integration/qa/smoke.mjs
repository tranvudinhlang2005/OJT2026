import assert from "node:assert/strict";
import { createHash, X509Certificate } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { chromium } from "../../FE/node_modules/playwright/index.mjs";

const origin = "https://ojt.localhost:8465";
const out = resolve(process.argv[2] ?? fileURLToPath(new URL("../.runtime/qa/", import.meta.url)));
const password = process.env.OJT_DEMO_PASSWORD;
if (!password) throw new Error("Set OJT_DEMO_PASSWORD for the fictional seed accounts.");
const cert = new X509Certificate(await readFile(new URL("../.runtime/tls-ojt/tls.crt", import.meta.url)));
const pin = createHash("sha256").update(cert.publicKey.export({ type: "spki", format: "der" })).digest("base64");
await mkdir(dirname(out), { recursive: true });
await mkdir(out);
const browser = await chromium.launch({
    channel: "chrome",
    args: [
        "--ignore-certificate-errors-spki-list=" + pin,
        "--host-resolver-rules=MAP ojt.localhost 127.0.0.1",
        "--no-proxy-server",
    ],
});

const cases = [];
let context;
let page;
let active;

async function run(id, description, verify) {
    active = { id, description, status: "FAIL", requests: [], screenshots: [] };
    cases.push(active);
    try {
        await verify();
        active.status = "PASS";
    } catch (error) {
        active.error = String(error.message).replaceAll(password, "[redacted]").split("\n").slice(0, 7).join("\n");
    }
    console.log(id, active.status, active.error ?? description);
}

async function newPage() {
    await context?.close();
    context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "vi-VN" });
    await context.route("**/*", route => {
        if (new URL(route.request().url()).origin === origin) return route.continue();
        return route.abort();
    });
    page = await context.newPage();
    page.setDefaultTimeout(8000);
}

function observe(response, expected) {
    assert.ok(response);
    const headers = response.headers();
    const uri = new URL(response.url());
    const row = {
        method: response.request().method(), path: uri.pathname, status: response.status(),
        edgeId: headers["x-waf-request-id"], traceId: headers["x-trace-id"] ?? null,
    };
    active.requests.push(row);
    assert.equal(row.status, expected, row.method + " " + row.path);
    assert.match(row.edgeId ?? "", /^[a-f0-9]{32}$/);
    if (row.path.startsWith("/api/")) assert.match(row.traceId ?? "", /^[a-f0-9-]{36}$/);
    return headers;
}

function waitApi(path, method = "GET") {
    return page.waitForResponse(r => new URL(r.url()).pathname === path && r.request().method() === method);
}

async function api(path, expected, method = "GET") {
    const answer = waitApi(path, method);
    await page.evaluate(async ({ path, method }) => { await fetch(path, { method }); }, { path, method });
    observe(await answer, expected);
}

async function shot(filename) {
    await page.screenshot({ path: resolve(out, filename), animations: "disabled" });
    active.screenshots.push(filename);
}

async function signIn(username, landing) {
    await newPage();
    await page.goto(origin + "/login");
    await page.getByPlaceholder("vd: seed.manager01").fill(username);
    await page.locator("input[type=password]").fill(password);
    const login = waitApi("/api/v1/auth/login", "POST");
    await page.getByRole("button", { name: "Đăng nhập vào hệ thống" }).click();
    observe(await login, 200);
    await page.waitForURL(landing, { timeout: 10000 });
    const cookies = (await context.cookies()).filter(cookie => cookie.name === "ACCESS_TOKEN");
    assert.ok(cookies.length === 1 && cookies[0].secure && cookies[0].httpOnly && cookies[0].sameSite === "Strict", "Expected the Secure HttpOnly Strict access cookie");
    active.accessCookieFlags = { secure: true, httpOnly: true, sameSite: "Strict" };
}

try {
    await run("WEB-01", "Trang đăng nhập, HTTPS và API từ chối phiên khách", async () => {
        await newPage();
        const headers = observe(await page.goto(origin + "/login"), 200);
        assert.equal(headers["x-content-type-options"], "nosniff");
        assert.match(headers["content-security-policy"], /frame-ancestors 'none'/);
        await page.getByRole("heading", { name: "Đăng nhập hệ thống" }).waitFor();
        await api("/api/v1/users", 401);
        await shot("01-guest-login.png");
    });

    await run("WEB-02", "Quản trị đăng nhập và mở danh mục khóa học", async () => {
        await signIn("admin", /\/admin\/?$/);
        const list = waitApi("/api/v1/courses");
        await page.getByRole("link", { name: "Khóa học & Phòng học" }).click();
        observe(await list, 200);
        await page.waitForURL(/\/admin\/courses-rooms/);
        await page.getByRole("heading", { name: /khóa học|phòng học/i }).first().waitFor();
        await page.getByText("JAVA101", { exact: true }).waitFor();
        await shot("02-admin-courses.png");
    });

    await run("WEB-03", "Quản lý đọc dashboard và bị từ chối danh sách tài khoản", async () => {
        await signIn("manager", /\/admin\/?$/);
        const summary = waitApi("/api/v1/dashboard/summary");
        await page.reload();
        observe(await summary, 200);
        await api("/api/v1/users", 403);
        await page.getByRole("heading", { name: "Biểu đồ Sĩ số theo lớp học" }).waitFor();
        await page.getByText("Đang tải dữ liệu lớp học...", { exact: true }).waitFor({ state: "hidden" });
        await shot("03-manager-dashboard.png");
    });

    await run("WEB-04", "Giảng viên mở lớp của mình", async () => {
        await signIn("gv01", /\/teacher\/schedule/);
        const profile = waitApi("/api/v1/instructors/me");
        const classes = waitApi("/api/v1/classes");
        await page.goto(origin + "/teacher/classes");
        const ownProfile = await profile;
        const ownClasses = await classes;
        observe(ownProfile, 200);
        observe(ownClasses, 200);
        assert.equal(new URL(ownClasses.url()).searchParams.get("instructorId"), String((await ownProfile.json()).id));
        active.classCodes = (await ownClasses.json()).items.map(item => item.classCode);
        assert.ok(active.classCodes.includes("DEMO-JAVA101"));
        await page.getByRole("heading", { name: "Lớp học phụ trách" }).waitFor();
        await page.getByText("DEMO-JAVA101", { exact: true }).waitFor();
        await shot("04-instructor-classes.png");
    });

    await run("WEB-05", "Học viên đọc hồ sơ và bị từ chối API quản trị", async () => {
        await signIn("sv01", /\/student\/schedule/);
        await page.goto(origin + "/student/profile");
        await page.getByRole("heading", { name: "Thông tin học vụ", exact: true }).waitFor();
        await api("/api/v1/students/me", 200);
        await api("/api/v1/users", 403);
        await shot("05-student-profile.png");
    });

    await run("SEC-01", "Thiếu CSRF bị từ chối và phiên học viên còn hiệu lực", async () => {
        await api("/api/v1/auth/logout", 403, "POST");
        await api("/api/v1/students/me", 200);
    });

    await run("SEC-02", "Đăng xuất bình thường và API từ chối phiên cũ", async () => {
        await page.getByRole("button", { name: /MSSV/ }).first().click();
        const logout = waitApi("/api/v1/auth/logout", "POST");
        await page.getByRole("button", { name: "Đăng xuất" }).click();
        const answer = await logout;
        observe(answer, 204);
        await page.waitForURL(/\/login/);
        await api("/api/v1/students/me", 401);
        await shot("06-logged-out.png");
    });
} finally {
    await context?.close();
    await browser.close();
    await writeFile(resolve(out, "browser-results.json"), JSON.stringify({ origin, testedAt: new Date().toISOString(), cases }, null, 2) + "\n");
}
process.exitCode = cases.every(test => test.status === "PASS") ? 0 : 1;
