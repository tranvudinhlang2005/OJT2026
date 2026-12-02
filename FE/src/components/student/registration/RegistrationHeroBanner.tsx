interface RegistrationHeroBannerProps {
  registeredCount: number;
}

export function RegistrationHeroBanner({
  registeredCount,
}: RegistrationHeroBannerProps) {
  return (
    <div className="rounded-2xl bg-gradient-to-r from-blue-700 via-blue-800 to-indigo-900 p-6 text-white shadow-md">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-blue-500/30 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider backdrop-blur-xs">
              Cổng đăng ký tín chỉ học phần
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
            Đăng ký lớp học phần trực tuyến
          </h1>
        </div>

        <div className="rounded-xl bg-white/10 p-4 backdrop-blur-md border border-white/15 min-w-[220px]">
          <div className="text-xs text-blue-200">Lớp đang đăng ký</div>
          <div className="mt-1 text-2xl font-bold text-white font-mono">
            {registeredCount}{' '}
            <span className="text-xs font-medium text-blue-200">lớp học phần</span>
          </div>
        </div>
      </div>
    </div>
  );
}
