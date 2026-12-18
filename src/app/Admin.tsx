import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { LockKeyhole, LogOut, RefreshCw } from 'lucide-react';
import { adminPath, ranges, type Daily, type Mode, type RangeDays, type Report } from '@/types/admin';
import { maxPasswordLength } from '@/lib/player';
import { modes, rate, summarize } from '@/lib/admin';
import { levels, type Difficulty } from '@/lib/ai/settings';
import { getHeroById } from '@/lib/heroes';
import './admin.css';

const unavailable = '统计服务暂不可用，请稍后重试';
const hero = (id: string) => getHeroById(id)?.name ?? id;
const tabs = ['活跃概览', '武将对阵', 'AI 与闯关', '玩家留存'];
const modeIds = Object.keys(modes) as Mode[];
const difficultyIds = Object.keys(levels) as Difficulty[];

async function post(body: object, signal?: AbortSignal) {
  return fetch(adminPath, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    cache: 'no-store', signal: signal ?? AbortSignal.timeout(15000),
  });
}

function Login({ onLogin }: { onLogin: () => void }) {
  const [email, setEmail] = useState('');
  const [mode, setMode] = useState<'password' | 'code' | 'verify'>('password');
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const passwordLogin = mode === 'password';
  function switchTo(next: typeof mode) {
    setMode(next);
    setError('');
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const proof = passwordLogin ? { password: fields.get('password') } : { code: fields.get('code') };
    setBusy(true);
    setError('');
    try {
      const response = await post(mode === 'code' ? { op: 'code', email } : { op: 'login', email, remember, ...proof });
      if (response.status === 401) {
        setError(passwordLogin ? '邮箱或密码不正确，或没有后台权限' : '邮箱未获授权或验证码无效');
      } else if (!response.ok) setError(unavailable);
      else if (mode === 'code') switchTo('verify');
      else onLogin();
    } catch { setError(unavailable); }
    finally { setBusy(false); }
  }
  return <main className="admin admin-login">
    <form onSubmit={submit}>
      <img src="/art/logo.svg?v=2" width="60" alt="" />
      <h1 className="brush">楚汉棋战</h1>
      <p><LockKeyhole size={15} /> 数据后台 · 仅限管理员</p>
      <div className="admin-methods" role="group" aria-label="登录方式">
        <button type="button" disabled={busy} aria-pressed={passwordLogin} onClick={() => switchTo('password')}>密码登录</button>
        <button type="button" disabled={busy} aria-pressed={!passwordLogin} onClick={() => passwordLogin && switchTo('code')}>验证码登录</button>
      </div>
      <label>管理员邮箱<input required name="email" type="email" autoComplete="username" maxLength={254}
        readOnly={mode === 'verify' || busy} placeholder="请输入已绑定的邮箱"
        value={email} onChange={e => setEmail(e.target.value)} /></label>
      {passwordLogin && <>
        <label>登录密码<input type="password" name="password" required maxLength={maxPasswordLength}
          readOnly={busy} autoComplete="current-password" placeholder="请输入游戏账号密码" /></label>
        <small>还没有密码？可用验证码登录，或在游戏「玩家档案」中设置密码。</small>
      </>}
      {mode === 'verify' && <>
        <label>邮箱验证码<input required autoFocus name="code" autoComplete="one-time-code" inputMode="numeric"
          readOnly={busy} pattern="[0-9]{6,10}" maxLength={10} /></label>
        <small>仅向已授权且已注册的邮箱发码。未收到请检查垃圾邮件，稍后重试。</small>
      </>}
      <label className="admin-remember">
        <input type="checkbox" checked={remember} disabled={busy} onChange={e => setRemember(e.target.checked)} />
        在此设备上保持登录 30 天
      </label>
      <small>{remember ? '仅建议在个人设备上使用。' : '未勾选时，登录有效期为 30 分钟。'}</small>
      {error && <div role="alert">{error}</div>}
      <button className="admin-primary" disabled={busy}>{busy ? '请稍候…' : mode === 'code' ? '发送验证码' : '登录后台'}</button>
      {mode === 'verify' && <button type="button" disabled={busy} onClick={() => switchTo('code')}>重新发码或修改邮箱</button>}
    </form>
  </main>;
}

function Table({ headers, rows }: { headers: string[]; rows: ReactNode[][] }) {
  return rows.length ? <div className="admin-table"><table>
    <thead><tr>{headers.map(h => <th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((row,i) => <tr key={i}>{row.map((value,j) => <td key={j}>{value}</td>)}</tr>)}</tbody>
  </table></div> : <p className="admin-empty">所选时段暂无记录</p>;
}

const trends = {
  all: { name: '全部玩家', lines: [
    { label: '访客', color: 'visitors', value: (d: Daily) => d.visitors },
    { label: '日活', color: 'dau', value: (d: Daily) => d.dau },
    { label: '周活', color: 'wau', value: (d: Daily) => d.wau },
    { label: '月活', color: 'mau', value: (d: Daily) => d.mau },
  ] },
  dau: { name: '日活对比', lines: [
    { label: '注册用户', color: 'visitors', value: (d: Daily) => d.registered_dau },
    { label: '游客', color: 'dau', value: (d: Daily) => d.dau - d.registered_dau },
  ] },
  visitors: { name: '访客对比', lines: [
    { label: '注册用户', color: 'visitors', value: (d: Daily) => d.registered_visitors },
    { label: '游客', color: 'dau', value: (d: Daily) => d.visitors - d.registered_visitors },
  ] },
};

function Trend({ daily }: { daily: Daily[] }) {
  const [selected, select] = useState('');
  const [view, setView] = useState<keyof typeof trends>('all');
  const { lines } = trends[view];
  const at = daily.findIndex(d => d.day === selected);
  const i = at < 0 ? daily.length - 1 : at;
  const max = Math.max(1, ...daily.flatMap(d => lines.map(line => line.value(d))));
  const x = (j: number) => daily.length === 1 ? 50 : j / (daily.length - 1) * 100;
  const y = (v: number) => 96 - 92 * v / max;
  return <section className="admin-panel">
    <h2>活跃趋势 <small>{daily[i].day}</small>
      <select aria-label="趋势指标" value={view} onChange={e => setView(e.target.value as keyof typeof trends)}>
        {Object.entries(trends).map(([id, item]) => <option key={id} value={id}>{item.name}</option>)}
      </select>
    </h2>
    <div className="admin-legend">{lines.map(({ label, color, value }) =>
      <span key={label} className={color}>{label} <b>{value(daily[i])}</b></span>)}</div>
    <div className="admin-plot" onPointerMove={e => {
      const rect = e.currentTarget.getBoundingClientRect();
      select(daily[Math.round((e.clientX - rect.left) / rect.width * (daily.length - 1))]?.day ?? '');
    }}>
      <small>{max}</small><small>0</small>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {[4,50,96].map(v => <line key={v} x2="100" y1={v} y2={v} />)}
        <line x1={x(i)} x2={x(i)} y2="100" strokeDasharray="2 2" />
        {[...lines].reverse().map(({ color, value }) => <polyline key={color} className={color}
          points={daily.map((d,j) => x(j) + ',' + y(value(d))).join(' ')} />)}
      </svg>
      {lines.map(({ color, value }) => <i key={color} className={color} style={{ left: x(i) + '%', top: y(value(daily[i])) + '%' }} />)}
    </div>
    <div className="admin-dates"><small>{daily[0].day}</small><small>{daily.at(-1)!.day}</small></div>
    {daily.length > 1 && <input type="range" min={0} max={daily.length-1} value={i} aria-label="查看日期"
      aria-valuetext={daily[i].day} onChange={e => select(daily[Number(e.target.value)].day)} />}
    <small>日活只计实际操作的玩家。周活和月活分别按近 7 天、30 天去重，含当日。</small>
  </section>;
}

function Dashboard({ data }: { data: Report }) {
  const [tab, setTab] = useState(0);
  const [mode, setMode] = useState<Mode>('online');
  const [kind, setKind] = useState<'ai' | 'campaign'>('campaign');
  const { daily, live, matches, retention, audience, registered_total } = data;
  const today = daily.at(-1)!;
  const stats = useMemo(() => summarize(matches), [matches]);
  const heroes = stats.list('hero/' + mode);
  const picks = heroes.reduce((acc,h) => acc+h.started,0);
  const total = matches.reduce((acc,g) => acc+g.started,0);
  const pct = (value: number | null) => value === null ? '—' : value + '%';
  return <>
    <div className="admin-live">
      <strong><i /> 实时在线 {live.online_visitors}</strong>
      <span>双人对弈 {live.playing_rooms} 桌</span><span>等待开局 {live.waiting_rooms} 桌</span>
      <span>断线保留 {live.disconnected_rooms} 桌</span>
    </div>
    <div className="admin-kpis">
      {[['注册用户总数',registered_total,'已绑定邮箱的档案'],
        ['今日访客',today.visitors,'注册 '+audience.registered.visitors+' · 游客 '+audience.guest.visitors],
        ['今日活跃玩家',today.dau,'注册 '+audience.registered.dau+' · 游客 '+audience.guest.dau],
        ['今日开局',today.started,'已结束 '+today.finished+' 局'],['今日联机',today.online_games,'建房 '+today.created_rooms+' · 配对 '+today.paired_rooms]].map(([title,n,note]) =>
        <div key={title}><span>{title}</span><b>{n}</b><small>{note}</small></div>)}
    </div>
    <nav aria-label="统计分类">{tabs.map((name,i) =>
      <button key={name} aria-pressed={tab===i} onClick={() => setTab(i)}>{name}</button>)}</nav>
    <div className="admin-dates"><small>北京时间 · {daily[0].day} 至 {today.day}</small><small>共 {total} 局</small></div>
    {tab === 0 && <>
      <div className="admin-split"><Trend daily={daily} />
        <section className="admin-panel"><h2>模式分布 <small>开局 / 完局</small></h2>
          {modeIds.map(id => {
            const g = stats.get(id);
            return <div className="admin-bar" key={id}>
              <div>{modes[id]} <span>{g.started} / {g.finished}</span></div>
              <div><i style={{width: (total ? g.started/total*100 : 0)+'%'}} /></div>
            </div>;
          })}
          <small>实际走子或发动技能后计为开局。对局按开局日归属。</small>
        </section>
      </div>
      <section className="admin-panel">
        <h2>玩家活跃对比 <small>在线按最近 90 秒统计</small></h2>
        <Table headers={['身份','在线','今日访客','日活','周活','月活','区间访客','区间活跃','游玩率']}
          rows={([['注册用户', audience.registered], ['游客', audience.guest]] as const).map(([label, a]) =>
            [label,a.online,a.visitors,a.dau,a.wau,a.mau,a.period_visitors,a.period_active,rate(a.period_active,a.period_visitors)])} />
        <small>按当前邮箱绑定状态分组。绑定后，此档案的历史活跃也归入注册用户。仅有恢复码的档案计为游客。</small>
        <small>区间人数按所选日期去重。游玩率为区间访客中实际操作过棋局的比例。</small>
      </section>
      <section className="admin-panel"><h2>每日对局</h2>
        <Table headers={['日期','访客','日活','开局','完局','联机','同屏','AI 自由','闯关','通关']}
          rows={[...daily].reverse().map(d => [d.day,d.visitors,d.dau,d.started,d.finished,d.online_games,d.local_games,d.free_ai,d.campaign_attempts,d.campaign_clears])}/>
      </section>
    </>}
    {tab === 1 && <>
      <section className="admin-panel"><h2>选将与胜率
        <select aria-label="对战模式" value={mode} onChange={e => setMode(e.target.value as Mode)}>
          {modeIds.map(id => <option key={id} value={id}>{modes[id]}</option>)}
        </select></h2>
        <Table headers={['武将','选取','选取率','完局','胜','和','负','胜率']}
          rows={heroes.map(h => [hero(h.id),h.started,rate(h.started,picks),h.finished,h.wins,h.draws,h.finished-h.wins-h.draws,rate(h.wins,h.finished)])} />
        <small>按玩家席位统计，AI 对战只计玩家一方。胜率按已结束对局计算，含和局。</small>
      </section>
      <section className="admin-panel"><h2>联机交手 <small>合并红黑方 · 排除镜像</small></h2>
        <Table headers={['武将组合','完局','左胜','和棋','右胜','左方胜率']}
          rows={stats.list('pair').filter(g=>g.finished).map(g => [g.id.split('/').map(hero).join(' 对 '),g.finished,g.wins,g.draws,g.finished-g.wins-g.draws,rate(g.wins,g.finished)])} />
        <small>小样本胜率容易波动，不能直接判定武将克制关系。</small>
      </section>
    </>}
    {tab === 2 && <section className="admin-panel"><h2>玩家挑战
      <select aria-label="挑战模式" value={kind} onChange={e => setKind(e.target.value as typeof kind)}>
        <option value="campaign">武将闯关</option><option value="ai">AI 自由对战</option>
      </select></h2>
      <Table headers={['难度','开局','完局','获胜','完局胜率','平均用时']}
        rows={difficultyIds.filter(id => kind === 'ai' || id !== 'novice').map(id => {
          const g = stats.get('level/'+kind+'/'+id);
          return [levels[id].name,g.started,g.finished,g.wins,rate(g.wins,g.finished),g.finished?(g.seconds/g.finished/60).toFixed(1)+' 分钟':'—'];
        })} />
      <h2>擂主表现</h2>
      <Table headers={['擂主','难度','挑战','完局','玩家胜','完局胜率',kind==='campaign'?'通关率':'挑战成功率']}
        rows={stats.list('boss/'+kind).map(g => {
          const [level,boss] = g.id.split('/');
          return [hero(boss),levels[level as Difficulty]?.name ?? '未知',g.started,g.finished,g.wins,rate(g.wins,g.finished),rate(g.wins,g.started)];
        })} />
      <small>完局胜率按已结束对局计算。挑战成功率和通关率按全部开局计算，含中途退出。</small>
    </section>}
    {tab === 3 && <section className="admin-panel"><h2>玩家留存</h2>
      <Table headers={['首次游玩日','新增玩家','次日留存','第 7 日留存']}
        rows={retention.map(r => [r.first_day,r.new_players,pct(r.day1_pct),pct(r.day7_pct)])} />
      <small>以首次记录到实际操作的日期分组。未到观察日显示 —，今天的数据仍在变化。</small>
    </section>}
  </>;
}

export default function Admin() {
  const [days, setDays] = useState<RangeDays>(7);
  const [data, setData] = useState<Report>();
  const [status, setStatus] = useState<'loading' | 'guest' | 'ready' | 'error' | 'disabled' | 'logout' | 'logoutError'>('loading');
  const [tick, refresh] = useState(0);
  const reload = () => refresh(n => n + 1);
  const active = status === 'loading' || status === 'ready' || status === 'error';

  useEffect(() => {
    document.title = '数据后台 · 楚汉棋战';
    if (!active) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    let current = true;
    async function load() {
      try {
        const res = await post({ op: 'stats', days }, controller.signal);
        if (!current) return;
        if (res.status === 401 || res.status === 404) {
          setData(undefined);
          setStatus(res.status === 401 ? 'guest' : 'disabled');
          return;
        }
        if (!res.ok) throw Error();
        const report: Report = await res.json();
        if (!report.daily?.length) throw Error();
        if (current) {
          setData(report);
          setStatus('ready');
        }
      } catch {
        if (current) {
          setData(undefined);
          setStatus('error');
        }
      } finally { clearTimeout(timeout); }
    }
    void load();
    return () => { current = false; controller.abort(); clearTimeout(timeout); };
  }, [days, tick, active]);

  useEffect(() => {
    if (!active) return;
    function visible() {
      if (document.visibilityState === 'visible') reload();
    }
    function hide() {
      setData(undefined);
      setStatus('loading');
    }
    const timer = setInterval(visible, 60000);
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', visible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', visible);
    };
  }, [active]);

  async function logout() {
    setData(undefined);
    setStatus('logout');
    try {
      const res = await post({ op: 'logout' });
      if (!res.ok) throw Error();
      setStatus('guest');
    } catch { setStatus('logoutError'); }
  }
  if (status === 'guest') return <Login onLogin={() => setStatus('loading')} />;
  return <main className="admin">
    <header>
      <h1><img src="/art/logo.svg?v=2" width="40" alt="" /><span className="brush">楚汉棋战</span>数据后台</h1>
      {active && <div>
        <select aria-label="统计周期" value={days} onChange={e => setDays(Number(e.target.value) as RangeDays)}>
          {ranges.map(n => <option key={n} value={n}>近 {n} 天</option>)}
        </select>
        <button onClick={reload}><RefreshCw size={15} />刷新</button>
        <button onClick={logout}><LogOut size={15} />退出</button>
      </div>}
    </header>
    {status === 'logoutError' ? <div role="alert">退出未确认，请检查网络。<button onClick={logout}>重试退出</button></div> : data ? <>
      <Dashboard data={data} />
      <footer>每分钟自动刷新 · 最近更新 {data.updated}（北京时间）</footer>
    </> : <p className="admin-empty" role="status">
      {status === 'disabled' ? '此环境未开放数据后台' : status === 'logout' ? '正在退出…' :
        status === 'error' ? unavailable : '正在核验访问权限…'}
    </p>}
  </main>;
}
