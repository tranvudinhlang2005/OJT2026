import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import axiosClient from '../../services/axiosClient';
import { useAuth } from '../../contexts/AuthContext';
import { formatDateTime } from '../../utils/dateFormat';

type Overview = {
  gateway: { mode: string; healthy: boolean; checkedAt: string | null; policyRevision: number };
  databaseReachable: boolean;
  eventCount: number;
  counts: Record<string, number>;
};

type Event = {
  at: string;
  category: string;
  action: 'DETECTED' | 'BLOCKED';
  ip: string;
  edgeId: string;
  httpStatus: number | null;
  traceId: string | null;
  ruleIds: number[];
};

type Policy = { revision: number; deniedIps: string[]; disabledRules: number[] };
type Rule = { id: number; name: string; source: string };

const categories: Record<string, string> = {
  SQL_INJECTION: 'SQL Injection',
  XSS: 'Cross-Site Scripting',
  PATH_TRAVERSAL: 'Path Traversal',
  REQUEST_POLICY: 'Quy tắc request',
  RATE_LIMIT: 'Giới hạn tần suất',
  IP_DENYLIST: 'IP bị chặn',
  DIAGNOSTIC: 'Chẩn đoán',
};

const surface = 'rounded-xl border border-slate-200 bg-white p-5 shadow-sm';
const button = 'rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium disabled:opacity-50';
const policyKey = ['p02-firewall', 'admin', 'policy'] as const;

async function load<T>(path: string): Promise<T> {
  return (await axiosClient.get<T>('/firewall/' + path)).data;
}

function EventTable({ events }: { events: Event[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[700px] text-left text-sm">
        <thead className="border-b border-slate-200 text-slate-600">
          <tr>
            <th className="py-3">Thời gian</th>
            <th>Loại</th>
            <th>Xử lý</th>
            <th>HTTP / Rule ID</th>
            <th>IP / Mã request WAF / Trace ID</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {events.map((event) => (
            <tr key={event.edgeId + event.category}>
              <td className="py-3 pr-3">{formatDateTime(event.at)}</td>
              <td className="pr-3">{categories[event.category] || event.category}</td>
              <td className="pr-3">{event.action === 'BLOCKED' ? 'Đã chặn' : 'Đã phát hiện'}</td>
              <td className="pr-3">
                {event.httpStatus ?? '—'} / {event.ruleIds.join(', ') || '—'}
              </td>
              <td className="font-mono text-xs">
                <div>{event.ip}</div>
                <div>{event.edgeId}</div>
                {event.traceId && <div>{event.traceId}</div>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {events.length === 0 && <p className="mt-4 text-sm text-slate-600">Chưa ghi nhận sự kiện.</p>}
    </div>
  );
}

export default function FirewallPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'TRAINING_ADMIN';
  const client = useQueryClient();
  const [ip, setIp] = useState('');

  const overview = useQuery({
    queryKey: ['p02-firewall', user?.role, 'overview'],
    queryFn: () => load<Overview>('overview'),
    refetchInterval: 4000,
  });
  const events = useQuery({
    queryKey: ['p02-firewall', 'admin', 'events'],
    queryFn: () => load<Event[]>('events'),
    enabled: isAdmin,
    refetchInterval: 4000,
  });
  const policy = useQuery({ queryKey: policyKey, queryFn: () => load<Policy>('policy'), enabled: isAdmin });
  const rules = useQuery({
    queryKey: ['p02-firewall', 'admin', 'rules'],
    queryFn: () => load<Rule[]>('rules'),
    enabled: isAdmin,
  });
  const update = useMutation({
    mutationFn: async (next: Policy) => (await axiosClient.put<Policy>('/firewall/policy', next)).data,
    onSuccess: (next) => {
      client.setQueryData(policyKey, next);
      setIp('');
    },
    onError: () => void client.invalidateQueries({ queryKey: policyKey }),
  });

  const gateway = overview.data?.gateway;
  const current = policy.data;
  const locked = update.isPending || !gateway?.healthy || !current || gateway.policyRevision !== current.revision;

  function addIp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = ip.trim();
    if (!locked && current && address && !current.deniedIps.includes(address)) {
      update.mutate({ ...current, deniedIps: [...current.deniedIps, address] });
    }
  }

  return (
    <div className="space-y-5 p-6 text-slate-900">
      <header className="flex items-center gap-3">
        <ShieldCheck className="h-7 w-7 text-indigo-600" aria-hidden="true" />
        <h1 className="text-2xl font-bold">Firewall</h1>
      </header>
      <section className={surface} aria-labelledby="waf-health">
        <h2 id="waf-health" className="font-semibold">Trạng thái WAF</h2>
        <p className="mt-2 text-sm" role="status">
          {overview.isPending ? 'Đang kiểm tra…' :
            gateway?.healthy ? 'Đang hoạt động · Detection Only' : 'Không nhận được trạng thái gateway.'}
        </p>
        {gateway?.checkedAt && <p className="mt-1 text-xs text-slate-500">
          Cập nhật {formatDateTime(gateway.checkedAt)}
        </p>}
        {overview.data && <p className="mt-2 text-sm">Backend API đã phản hồi · PostgreSQL {
          overview.data.databaseReachable ? 'đang kết nối' : 'không phản hồi'
        }</p>}
        {isAdmin && current && gateway?.healthy && gateway.policyRevision < current.revision && (
          <p className="mt-2 text-sm text-amber-700">Gateway đang áp dụng cấu hình.</p>
        )}
      </section>
      <section className={surface} aria-labelledby="waf-overview">
        <h2 id="waf-overview" className="font-semibold">Giám sát sự kiện</h2>
        {overview.data && (
          <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-lg bg-indigo-50 p-3">
              <dt className="text-sm">Tổng trong cửa sổ lưu</dt>
              <dd className="mt-1 text-2xl font-semibold">{overview.data.eventCount}</dd>
            </div>
            {Object.entries(overview.data.counts).map(([category, count]) => (
              <div key={category} className="rounded-lg bg-slate-50 p-3">
                <dt className="text-sm">{categories[category] || category}</dt>
                <dd className="mt-1 text-2xl font-semibold">{count}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>
      {isAdmin && (
        <>
          <section className={surface} aria-labelledby="waf-event-list">
            <h2 id="waf-event-list" className="font-semibold">Nhật ký sự kiện WAF</h2>
            {events.isError ? <p className="mt-2 text-sm text-red-700">Không tải được nhật ký.</p> : (
              <EventTable events={events.data || []} />
            )}
          </section>
          {current && (
            <div className="grid gap-5 lg:grid-cols-2">
              <section className={surface} aria-labelledby="waf-ip">
                <h2 id="waf-ip" className="font-semibold">Quản lý IP</h2>
                <form className="mt-4 flex flex-wrap gap-2" onSubmit={addIp}>
                  <input aria-label="Địa chỉ IPv4" placeholder="Địa chỉ IPv4" value={ip}
                    maxLength={15} onChange={(event) => setIp(event.target.value)}
                    className="min-w-40 rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
                  <button type="submit" className={button} disabled={locked}>Thêm IP chặn</button>
                </form>
                <ul className="mt-3 divide-y divide-slate-100">
                  {current.deniedIps.map((address) => (
                    <li key={address} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <span className="font-mono">{address}</span>
                      <button type="button" className={button} disabled={locked}
                        aria-label={'Bỏ chặn ' + address}
                        onClick={() => update.mutate({
                          ...current, deniedIps: current.deniedIps.filter((entry) => entry !== address),
                        })}>Bỏ chặn</button>
                    </li>
                  ))}
                </ul>
              </section>
              <section className={surface} aria-labelledby="waf-rules">
                <h2 id="waf-rules" className="font-semibold">Quy tắc có thể cấu hình</h2>
                <ul className="mt-3 divide-y divide-slate-100">
                  {rules.data?.map((rule) => {
                    const disabled = current.disabledRules.includes(rule.id);
                    return (
                      <li key={rule.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                        <span>{rule.name} <span className="text-slate-500">· {rule.id}</span></span>
                        <button type="button" className={button} disabled={locked}
                          aria-label={(disabled ? 'Bật rule ' : 'Tắt rule ') + rule.id}
                          onClick={() => update.mutate({
                            ...current,
                            disabledRules: disabled
                              ? current.disabledRules.filter((entry) => entry !== rule.id)
                              : [...current.disabledRules, rule.id],
                          })}>{disabled ? 'Bật lại' : 'Tắt'}</button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            </div>
          )}
          {(update.isError || policy.isError || rules.isError) && (
            <p className="text-sm text-red-700" role="alert">Chưa thể tải hoặc lưu cấu hình WAF. Hãy tải lại và kiểm tra dữ liệu.</p>
          )}
        </>
      )}
    </div>
  );
}
