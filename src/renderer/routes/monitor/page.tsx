import { useEffect, useState } from 'react';
import { cola } from '../../lib/api';
import { Icon } from '../../Icon';

// Read only system counters. No user-controlled content is interpolated into the command.
const sample = `export LC_ALL=C
test -r /proc/stat && test -r /proc/meminfo && test -r /proc/loadavg || exit 2
awk '/^cpu / {printf "%.0f %.0f\\n", $2+$3+$4+$5+$6+$7+$8+$9, $5+$6; exit}' /proc/stat
awk '/^MemTotal:/ {t=$2} /^MemAvailable:/ {a=$2} END {print t,a}' /proc/meminfo
df -Pk / | awk 'END {print $2,$3}'
awk '{print $1}' /proc/loadavg`;

type Counters = { ticks: number; idle: number; total: number; available: number; disk: number; used: number; load: number };
type Snapshot = Counters & { cpu?: number };

function parseCounters(output: string): Counters {
  const fields = output.trim().split(/\s+/).map(Number);
  const [ticks, idle, total, available, disk, used, load] = fields;
  if (fields.length !== 7 || fields.some(v => !Number.isFinite(v) || v < 0) || !total || !disk || available > total || idle > ticks) {
    throw new Error('无法读取系统指标');
  }
  return { ticks, idle, total, available, disk, used, load };
}

const percent = (ratio: number) => Math.round(Math.min(1, Math.max(0, ratio)) * 100) + '%';
const gib = (kb: number) => (kb / 1048576).toFixed(1);

export function RemoteStatus({ id, host, active, connected }: { id: string; host: string; active: boolean; connected: boolean }) {
  const [enabled, setEnabled] = useState(false);
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [error, setError] = useState('');

  useEffect(() => {
    if (!enabled || !active || !connected) return;
    let closed = false;
    let timer: number;
    let previous: Counters | undefined;
    setSnapshot(undefined);
    setError('');
    async function update() {
      try {
        const { code, stdout } = await cola.exec(id, sample);
        if (closed) return;
        if (code !== 0) throw new Error('远程监控需要 Linux 和读取系统指标的权限');
        const current = parseCounters(stdout);
        const cpu = previous && current.ticks > previous.ticks
          ? 1 - (current.idle - previous.idle) / (current.ticks - previous.ticks) : undefined;
        previous = current;
        setSnapshot({ ...current, cpu });
        timer = window.setTimeout(update, cpu === undefined ? 1000 : 5000);
      } catch (err) {
        if (!closed) {
          setError((err as Error).message);
          setSnapshot(undefined);
          setEnabled(false);
        }
      }
    }
    update();
    return () => { closed = true; clearTimeout(timer); };
  }, [id, enabled, active, connected]);

  const s = snapshot;
  return <footer className="remote-status">
    <span className="flex items-center gap-2 min-w-0"><span className={connected ? 'dot online' : 'dot'} /><span className="truncate" title={host}>{host}</span></span>
    {connected && <>
      {enabled && s ? <>
        <span>CPU <b>{s.cpu === undefined ? '采样中' : percent(s.cpu)}</b></span>
        <span title={`${gib(s.total - s.available)} / ${gib(s.total)} GiB`}>内存 <b>{percent(1 - s.available / s.total)}</b></span>
        <span title={`${gib(s.used)} / ${gib(s.disk)} GiB`}>磁盘 / <b>{percent(s.used / s.disk)}</b></span>
        <span title="最近 1 分钟平均负载">负载 <b>{s.load.toFixed(2)}</b></span>
      </> : <span className="truncate">{enabled ? '正在读取远程指标…' : error}</span>}
      <button onClick={() => setEnabled(!enabled)} title="仅在当前终端可见时，每 5 秒读取远程 Linux 主机指标">
        <Icon name="monitor" size={15} />{enabled ? '停止监控' : '开启监控'}
      </button>
    </>}
  </footer>;
}
