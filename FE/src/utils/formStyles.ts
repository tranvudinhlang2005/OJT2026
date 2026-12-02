export function formInputClassName(hasError?: boolean, extra = ''): string {
  return `w-full rounded-lg border p-2 text-sm text-slate-800 focus:outline-none focus:ring-1 ${extra} ${
    hasError
      ? 'border-rose-400 bg-rose-50/30 text-rose-900 focus:border-rose-500 focus:ring-rose-500'
      : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-500'
  }`;
}
