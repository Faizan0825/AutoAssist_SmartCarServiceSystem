'use client';

import React, { useEffect, useRef, useState } from 'react';

/** Checked for colour blindness and contrast on white. */
const COLORS = ['#059669', '#4f46e5'];
const HEIGHT = 200;
const PAD = { top: 12, right: 12, bottom: 24, left: 44 };

const full = (n: number) => n.toLocaleString('en-PK');
const short = (n: number, max: number) =>
  max < 10_000 ? full(n) : new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);

/** 2026-12-08, 2026-W50 or 2026-12 in a form that people read. */
function periodName(period: string): string {
  if (period.includes('W')) return `Week ${Number(period.slice(6))}, ${period.slice(0, 4)}`;
  const date = new Date(`${period.length === 7 ? `${period}-01` : period}T00:00:00`);
  return date.toLocaleDateString('en-PK', period.length === 7 ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' });
}

function niceMax(value: number): number {
  if (value <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 4, 5, 8, 10].map((n) => n * power).find((n) => n >= value)!;
}

export interface Series {
  key: string;
  label: string;
}

/** One or two lines over time, with a readout for each period and a table for everyone who prefers numbers. */
export function Trend({ title, rows, series, money }: { title: string; rows: any[]; series: Series[]; money?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    if (box.current) observer.observe(box.current);
    return () => observer.disconnect();
  }, [asTable]);

  const max = niceMax(Math.max(0, ...rows.flatMap((row) => series.map((s) => row[s.key]))));
  const x = (i: number) => PAD.left + (rows.length < 2 ? 0.5 : i / (rows.length - 1)) * Math.max(0, width - PAD.left - PAD.right);
  const y = (value: number) => PAD.top + (1 - value / max) * (HEIGHT - PAD.top - PAD.bottom);
  const value = (n: number) => (money ? `Rs. ${full(n)}` : full(n));
  const isEmpty = rows.every((row) => series.every((s) => !row[s.key]));
  const labels = rows.length < 2 ? [0] : width < 400 ? [0, rows.length - 1] : [0, Math.floor((rows.length - 1) / 2), rows.length - 1];
  const move = (e: React.PointerEvent) => {
    const left = e.clientX - box.current!.getBoundingClientRect().left - PAD.left;
    const share = left / Math.max(1, width - PAD.left - PAD.right);
    setActive(Math.min(rows.length - 1, Math.max(0, Math.round(share * (rows.length - 1)))));
  };
  const shown = active !== null && rows[active] ? rows[active] : null;

  return (
    <section className="bg-white rounded-xl border border-slate-200 p-5 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <h2 className="font-semibold text-slate-900">{title}</h2>
        <button type="button" aria-pressed={asTable} onClick={() => setAsTable(!asTable)} className="text-xs font-semibold text-emerald-700 hover:underline">{asTable ? 'Show chart' : 'Show table'}</button>
      </div>
      {series.length > 1 && (
        <p className="flex gap-4 text-xs text-slate-600 mb-1">
          {series.map((s, i) => <span key={s.key} className="flex items-center gap-1.5"><span className="w-3 h-0.5" style={{ background: COLORS[i] }} />{s.label}</span>)}
        </p>
      )}
      {asTable ? (
        <div className="max-h-[220px] overflow-y-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-600"><th scope="col">Period</th>{series.map((s) => <th key={s.key} scope="col" className="text-right">{s.label}</th>)}</tr></thead>
            <tbody>{rows.map((row) => <tr key={row.period} className="border-t border-slate-100"><td className="py-1">{periodName(row.period)}</td>{series.map((s) => <td key={s.key} className="text-right tabular-nums">{value(row[s.key])}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : isEmpty ? (
        <p className="h-[200px] flex items-center justify-center text-sm text-slate-500">Nothing in this period</p>
      ) : (
        <div
          ref={box}
          className="relative touch-pan-y"
          tabIndex={0}
          role="img"
          aria-label={`${title}. Use the arrow keys to read the values, or show the table.`}
          onPointerMove={move}
          onPointerLeave={() => setActive(null)}
          onBlur={() => setActive(null)}
          onKeyDown={(e) => {
            const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
            if (!step) return;
            e.preventDefault();
            setActive((i) => Math.min(rows.length - 1, Math.max(0, (i ?? (step > 0 ? -1 : rows.length)) + step)));
          }}
        >
          <svg width={width} height={HEIGHT} className="block">
            {[0, max / 2, max].map((tick) => (
              <g key={tick}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} stroke="#e2e8f0" />
                <text x={PAD.left - 8} y={y(tick) + 4} textAnchor="end" fontSize={11} fill="#475569">{short(tick, max)}</text>
              </g>
            ))}
            {labels.map((i) => (
              <text key={i} x={x(i)} y={HEIGHT - 6} fontSize={11} fill="#475569" textAnchor={rows.length < 2 || (i && i < rows.length - 1) ? 'middle' : i ? 'end' : 'start'}>{periodName(rows[i].period)}</text>
            ))}
            {shown && <line x1={x(active!)} x2={x(active!)} y1={PAD.top} y2={HEIGHT - PAD.bottom} stroke="#94a3b8" />}
            {series.map((s, n) => (
              <g key={s.key}>
                <polyline points={rows.map((row, i) => `${x(i)},${y(row[s.key])}`).join(' ')} fill="none" stroke={COLORS[n]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                {(rows.length === 1 || shown) && <circle cx={x(shown ? active! : 0)} cy={y((shown || rows[0])[s.key])} r={5} fill={COLORS[n]} stroke="#fff" strokeWidth={2} />}
              </g>
            ))}
          </svg>
          {shown && (
            <div className="absolute top-0 pointer-events-none bg-white border border-slate-200 shadow-lg rounded-lg px-3 py-2 text-xs whitespace-nowrap" style={x(active!) > width / 2 ? { right: width - x(active!) + 10 } : { left: x(active!) + 10 }}>
              <p className="text-slate-600">{periodName(shown.period)}</p>
              {series.map((s, i) => <p key={s.key} className="flex items-center gap-1.5 text-slate-900"><span className="w-2 h-2 rounded-full" style={{ background: COLORS[i] }} /><strong>{value(shown[s.key])}</strong> {s.label}</p>)}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export function Ranking({ title, rows }: { title: string; rows: { label: string; value: number }[] }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <section className="bg-white rounded-xl border border-slate-200 p-5 min-w-0">
      <h2 className="font-semibold text-slate-900 mb-3">{title}</h2>
      {rows.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-500">Nothing in this period</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((row) => (
            <li key={row.label} title={`${row.label}: ${full(row.value)}`} className="grid grid-cols-[9rem_1fr] items-center gap-3 text-sm">
              <span className="truncate text-slate-700">{row.label}</span>
              <span className="flex items-center gap-2">
                <span className="h-3 rounded-r" style={{ width: `calc(${(row.value / max) * 100}% - 3rem)`, minWidth: 3, background: COLORS[0] }} />
                <span className="tabular-nums text-slate-900">{full(row.value)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** One hue from light to dark for "how many": empty hours stay grey. */
export const SEQUENTIAL = ['#d1fae5', '#a7f3d0', '#6ee7b7', '#34d399', '#10b981', '#059669', '#047857', '#065f46'];
export const shade = (value: number, max: number) =>
  value <= 0 ? '#f1f5f9' : SEQUENTIAL[Math.min(SEQUENTIAL.length - 1, Math.floor((value / Math.max(1, max)) * (SEQUENTIAL.length - 1)))];

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Requests per weekday and hour (Pakistan time), as a grid of shaded squares, or as a table. */
export function HourGrid({ title, rows }: { title: string; rows: number[][] }) {
  const [asTable, setAsTable] = useState(false);
  const max = Math.max(0, ...rows.flat());
  const busiest = max ? rows.flatMap((hours, day) => hours.map((value, hour) => ({ day, hour, value }))).sort((a, b) => b.value - a.value)[0] : null;
  const hourName = (hour: number) => `${String(hour).padStart(2, '0')}:00`;
  return (
    <section className="bg-white rounded-xl border border-slate-200 p-5 min-w-0">
      <div className="flex items-center justify-between gap-3 mb-1">
        <h2 className="font-semibold text-slate-900">{title}</h2>
        <button type="button" aria-pressed={asTable} onClick={() => setAsTable(!asTable)} className="text-xs font-semibold text-emerald-700 hover:underline">{asTable ? 'Show chart' : 'Show table'}</button>
      </div>
      {busiest && <p className="text-sm text-slate-600 mb-3">Busiest: {DAYS[busiest.day]} {hourName(busiest.hour)} ({full(busiest.value)})</p>}
      {!max ? (
        <p className="py-10 text-center text-sm text-slate-500">Nothing in this period</p>
      ) : asTable ? (
        <div className="overflow-x-auto">
          <table className="text-xs tabular-nums">
            <thead><tr><th className="pr-2 text-left">Day</th>{rows[0].map((_, hour) => <th key={hour} className="px-1 font-normal text-slate-500">{hour}</th>)}</tr></thead>
            <tbody>{rows.map((hours, day) => <tr key={day}><th className="pr-2 text-left font-medium">{DAYS[day]}</th>{hours.map((value, hour) => <td key={hour} className="px-1 text-center">{value}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <div className="grid gap-[2px] min-w-[560px]" style={{ gridTemplateColumns: '2.5rem repeat(24, minmax(0, 1fr))' }}>
            {rows.map((hours, day) => (
              <React.Fragment key={day}>
                <span className="text-xs text-slate-600 self-center">{DAYS[day]}</span>
                {hours.map((value, hour) => (
                  <span key={hour} title={`${DAYS[day]} ${hourName(hour)}: ${full(value)}`} className="aspect-square rounded-[3px]" style={{ background: shade(value, max) }} />
                ))}
              </React.Fragment>
            ))}
            <span />
            {rows[0].map((_, hour) => <span key={hour} className="text-[10px] text-slate-500 text-center">{hour % 3 === 0 ? hour : ''}</span>)}
          </div>
          <div className="flex items-center gap-1 mt-3 text-xs text-slate-500">
            Fewer {SEQUENTIAL.map((color) => <span key={color} className="w-4 h-3 rounded-sm" style={{ background: color }} />)} More
          </div>
        </div>
      )}
    </section>
  );
}
