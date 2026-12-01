import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, ReferenceLine, Cell, LabelList, ComposedChart, Line, Area } from 'recharts';
import { rs } from '../api.js';
import { useT } from '../i18n.jsx';

const tip = { borderRadius: 12, border: '1px solid #E3ECEF', boxShadow: '0 8px 24px rgba(11,34,48,.12)', fontSize: 13 };

export function WeeklyChart({ weeks, need, height = 260 }) {
  const { t, db } = useT();
  const data = weeks.map((w) => ({ name: db(w.week_start), base: Math.min(w.net, need), extra: Math.max(0, w.net - need), short: Math.max(0, need - w.net), total: w.net }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 26, right: 8, left: 8, bottom: 0 }} barCategoryGap="28%">
        <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 11.5, fill: '#5B6B73' }} />
        <YAxis hide domain={[0, (max) => Math.max(max, need) * 1.15]} />
        <Tooltip contentStyle={tip} formatter={(v, n) => [rs(v), t(n)]} cursor={{ fill: 'rgba(18,112,122,.06)' }} />
        <Bar dataKey="base" stackId="a" fill="#12707A" name="Bills & personal" animationDuration={900} />
        <Bar dataKey="extra" stackId="a" fill="#F2A541" name="Extra → reserve" radius={[7, 7, 0, 0]} animationDuration={900} />
        <Bar dataKey="short" stackId="a" fill="#FBD3D3" stroke="#D64545" strokeDasharray="4 3" name="Short → from reserve" radius={[7, 7, 0, 0]} animationDuration={900}
          label={({ x, y, width, index }) => <text x={x + width / 2} y={y - 7} textAnchor="middle" fontSize={11} fontWeight={700} fill="#14232C">{`₹${(data[index].total / 1000).toFixed(1)}k`}</text>} />
        <ReferenceLine y={need} stroke="#0B2230" strokeWidth={2} strokeDasharray="7 5" />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function YearChart({ months, height = 240, current }) {
  const { t, mon } = useT();
  const data = months.map((m) => ({ name: mon(m.month), month: m.month, slow: m.slow, need: m.need, gap: m.lean ? m.gap : 0, p50: m.p50, lean: m.lean, actual: m.actual }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={data} margin={{ top: 22, right: 8, left: 8, bottom: 0 }} barCategoryGap="22%">
        <XAxis dataKey="name" tickLine={false} axisLine={false} tick={({ x, y, payload, index }) => (
          <text x={x} y={y + 12} textAnchor="middle" fontSize={12} fontWeight={data[index]?.lean ? 800 : 600} fill={data[index]?.lean ? '#D64545' : data[index]?.month === current ? '#B5761A' : '#4A626C'}>{payload.value}</text>)} />
        <YAxis hide domain={[0, (max) => max * 1.12]} />
        <Tooltip contentStyle={tip} formatter={(v, n) => [rs(v), t(n)]} />
        <Bar dataKey="slow" stackId="a" name="Slow-case income" animationDuration={1000}>
          {data.map((d, i) => <Cell key={i} fill={d.lean ? '#E36B6B' : d.month === current ? '#3FA7C9' : '#9FD3E3'} />)}
        </Bar>
        <Bar dataKey="gap" stackId="a" name="Short of need" fill="#FBD3D3" stroke="#D64545" strokeDasharray="4 3" radius={[6, 6, 0, 0]}
          label={({ x, y, width, index }) => data[index].gap ? <text x={x + width / 2} y={y - 6} textAnchor="middle" fontSize={11} fontWeight={800} fill="#D64545">{`−₹${(data[index].gap / 1000).toFixed(1)}k`}</text> : null} />
        <Line dataKey="need" name="Monthly need" stroke="#0B2230" strokeWidth={2} strokeDasharray="7 5" dot={false} type="step" />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function ReserveChart({ months, height = 200 }) {
  const { t, mon } = useT();
  const data = months.map((m) => ({ name: mon(m.month), reserve: m.end_reserve, borrowed: m.borrowed }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={data} margin={{ top: 10, right: 8, left: 8, bottom: 0 }}>
        <defs><linearGradient id="rg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#3FA7C9" stopOpacity={0.5} /><stop offset="100%" stopColor="#3FA7C9" stopOpacity={0.05} /></linearGradient></defs>
        <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 11.5, fill: '#5B6B73' }} />
        <YAxis hide />
        <Tooltip contentStyle={tip} formatter={(v, n) => [rs(v), t(n)]} />
        <Area dataKey="reserve" name="Reserve at month end" stroke="#12707A" strokeWidth={2.5} fill="url(#rg)" animationDuration={1200} />
        <Bar dataKey="borrowed" name="Borrowed" fill="#E36B6B" barSize={14} radius={[4, 4, 0, 0]} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
