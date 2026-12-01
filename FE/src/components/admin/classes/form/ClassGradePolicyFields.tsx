export interface ClassGradePolicy {
  minAttendancePct: number;
  passScore: number;
  midtermWeight: number;
  finalWeight: number;
}

interface ClassGradePolicyFieldsProps {
  policy: ClassGradePolicy;
}

export function ClassGradePolicyFields({ policy }: ClassGradePolicyFieldsProps) {
  const fields = [
    {
      label: 'Chuyên cần tối thiểu (%)',
      value: policy.minAttendancePct,
      title: 'Ngưỡng chuyên cần được quy định theo môn học và không thể sửa tại lớp học',
    },
    {
      label: 'Điểm qua môn (Hệ 10)',
      value: policy.passScore,
      title: 'Điểm qua môn được quy định theo môn học và không thể sửa tại lớp học',
    },
    {
      label: 'Trọng số giữa kỳ (Quy định theo môn)',
      value: policy.midtermWeight,
      title: 'Trọng số được quy định theo môn học và không thể sửa tại lớp học',
    },
    {
      label: 'Trọng số cuối kỳ (Quy định theo môn)',
      value: policy.finalWeight,
      title: 'Trọng số được quy định theo môn học và không thể sửa tại lớp học',
    },
  ];

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600 mb-3">
        Quy tắc đánh giá & Điểm số
      </h4>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {fields.map((field) => (
          <div key={field.label}>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              {field.label}
            </label>
            <input
              type="number"
              disabled
              value={field.value}
              title={field.title}
              className="w-full rounded-lg border border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed px-2.5 py-1.5 text-sm"
            />
          </div>
        ))}
      </div>
    </div>
  );
}
