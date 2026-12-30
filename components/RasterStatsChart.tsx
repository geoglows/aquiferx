import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  ComposedChart, Area, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine
} from 'recharts';
import { Settings } from 'lucide-react';
import { RasterFrameStats } from '../types';
import { dateTime } from '../utils/dates';
import { niceAxis, stepsForHeight, yearTicks } from '../utils/chartAxes';

interface RasterStatsChartProps {
  stats: RasterFrameStats[];
  dataTypeName: string;
  dataTypeUnit: string;
  isWaterLevel: boolean;      // sets what shows to start with; give the chart a new key when it changes
  referenceDate?: number;
}

// One entry of the legend: a sample of the line or the band, and its name
const LegendItem: React.FC<{ name: string; color: string; band?: number; dash?: string }> = ({ name, color, band, dash }) => (
  <span className="flex items-center gap-1.5 whitespace-nowrap">
    <svg width={20} height={10} aria-hidden="true">
      {band !== undefined
        ? <rect width={20} height={10} rx={2} fill={color} fillOpacity={band} />
        : <line x1={0} y1={5} x2={20} y2={5} stroke={color} strokeWidth={2} strokeDasharray={dash} />}
    </svg>
    {name}
  </span>
);

const RasterStatsChart: React.FC<RasterStatsChartProps> = ({
  stats, dataTypeName, dataTypeUnit, isWaterLevel, referenceDate
}) => {
  // Starts with the typical well alone. For water quality that is the median: one or two very high wells can carry the
  // mean far above the rest. The bands are wide wherever values differ across the aquifer, so they wait in the settings
  const [showMean, setShowMean] = useState(isWaterLevel);
  const [showStd, setShowStd] = useState(false);
  const [showMedian, setShowMedian] = useState(!isWaterLevel);
  const [showIqr, setShowIqr] = useState(false);
  const [showMinMax, setShowMinMax] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!settingsOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [settingsOpen]);

  const chartData = useMemo(() =>
    stats.filter(s => s.count > 0).map(s => {
      const stdLow = Math.round((s.mean - s.std) * 100) / 100;
      const stdHigh = Math.round((s.mean + s.std) * 100) / 100;
      return {
        date: dateTime(s.date),
        mean: s.mean,
        median: s.median,
        count: s.count,
        std: s.std,
        p25: s.p25,
        p75: s.p75,
        min: s.min,
        max: s.max,
        // Stacked band data: base + height
        mmBand: s.max - s.min,
        iqrBand: s.p75 - s.p25,
        stdBase: stdLow,
        stdBand: stdHigh - stdLow,
      };
    }),
  [stats]);

  const [chartH, setChartH] = useState(0);
  const yAxis = useMemo(() => {
    let lo = Infinity, hi = -Infinity;
    for (const d of chartData) {
      if (showMean) { lo = Math.min(lo, d.mean); hi = Math.max(hi, d.mean); }
      if (showMedian) { lo = Math.min(lo, d.median); hi = Math.max(hi, d.median); }
      if (showStd) { lo = Math.min(lo, d.stdBase); hi = Math.max(hi, d.stdBase + d.stdBand); }
      if (showIqr) { lo = Math.min(lo, d.p25); hi = Math.max(hi, d.p75); }
      if (showMinMax) { lo = Math.min(lo, d.min); hi = Math.max(hi, d.max); }
    }
    return lo <= hi ? niceAxis(lo, hi, stepsForHeight(chartH)) : null;   // null when everything is off
  }, [chartData, showMean, showStd, showMedian, showIqr, showMinMax, chartH]);

  // The legend, the settings and the tooltip use these names
  const items = [
    { name: 'Mean', on: showMean, set: setShowMean, color: '#60a5fa', accent: 'accent-blue-500' },
    { name: 'Median', on: showMedian, set: setShowMedian, color: '#a855f7', dash: '6 3', accent: 'accent-purple-500' },
    { name: 'Mean ± standard deviation', on: showStd, set: setShowStd, color: '#93c5fd', band: 0.5, accent: 'accent-blue-500' },
    { name: '25th to 75th percentile', on: showIqr, set: setShowIqr, color: '#5eead4', band: 0.45, accent: 'accent-teal-500', tip: 'The middle half of the wells' },
    { name: 'Lowest to highest', on: showMinMax, set: setShowMinMax, color: '#fdba74', band: 0.35, accent: 'accent-orange-500' },
  ];

  const xTicks = useMemo(() =>
    chartData.length === 0 ? [] : yearTicks(chartData[0].date, chartData[chartData.length - 1].date),
  [chartData]);

  if (chartData.length === 0) return <div className="text-sm text-[var(--text-faint)] p-4">No statistics available.</div>;

  return (
    <div className="w-full h-full relative flex flex-col">
      {/* What is showing now, beside the settings button. The bands' opacities are a little above the chart's, to read at this size */}
      <div className="flex flex-wrap gap-x-4 gap-y-1 pl-3 pr-8 pt-1 pb-2 text-[11px] text-[var(--text-dim)]">
        {items.filter(i => i.on).map(i => <LegendItem key={i.name} name={i.name} color={i.color} band={i.band} dash={i.dash} />)}
      </div>
      <div className="absolute top-0 right-0 z-10" ref={settingsRef}>
        <button
          onClick={() => setSettingsOpen(p => !p)}
          className="p-1 rounded transition-colors text-[var(--text-faint)] hover:text-[var(--accent)] hover:bg-[var(--surface2)]"
          title="Chart settings"
        >
          <Settings size={14} />
        </button>
        {settingsOpen && (
          <div className="rfs-card absolute right-0 top-7 z-10 p-3 space-y-2 min-w-[180px]">
            {items.map(i => (
              <label key={i.name} title={i.tip} className="flex items-center gap-2 cursor-pointer text-xs text-[var(--text-dim)] whitespace-nowrap">
                <input type="checkbox" checked={i.on} onChange={e => i.set(e.target.checked)} className={`${i.accent} rounded`} />
                {i.name}
              </label>
            ))}
          </div>
        )}
      </div>
      <div className="flex-1 min-h-0">
      <ResponsiveContainer width="100%" height="100%" onResize={(_, h) => setChartH(h)}>
        <ComposedChart data={chartData} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--chart-grid)" />
          <XAxis
            dataKey="date" type="number" domain={['dataMin', 'dataMax']} ticks={xTicks}
            tickFormatter={(t: number) => new Date(t).getUTCFullYear().toString()}
            stroke="var(--chart-axis)" fontSize={10}
          />
          <YAxis
            stroke="var(--chart-axis)" fontSize={10}
            domain={yAxis?.domain}
            ticks={yAxis?.ticks}
            // The bands are stacked on transparent areas that start at zero; without this the axis stretched down to 0
            allowDataOverflow
            tickFormatter={(v: number) => v.toLocaleString(undefined, { maximumFractionDigits: 1 })}
            label={{ value: `${dataTypeName} (${dataTypeUnit})`, angle: -90, position: 'insideLeft', style: { textAnchor: 'middle', fill: 'var(--chart-text)', fontSize: 10 } }}
          />
          <Tooltip
            content={({ label, payload }) => {
              if (!payload || payload.length === 0) return null;
              const d = chartData.find(c => c.date === label);
              if (!d) return null;
              return (
                <div className="rfs-tip px-3 py-2 text-[10px] space-y-0.5">
                  <div className="text-[var(--text-faint)] mb-1">{new Date(label as number).toLocaleDateString()} — {d.count} wells</div>
                  {showMean && <div className="text-blue-700 font-medium">Mean: {d.mean} {dataTypeUnit}</div>}
                  {showMedian && <div className="text-purple-600 font-medium">Median: {d.median} {dataTypeUnit}</div>}
                  {showStd && <div className="text-blue-400">Mean ± standard deviation: {d.mean} ± {d.std.toFixed(1)}</div>}
                  {showIqr && <div className="text-teal-600">25th to 75th percentile: {d.p25} to {d.p75}</div>}
                  {showMinMax && <div className="text-orange-600">Lowest to highest: {d.min} to {d.max}</div>}
                </div>
              );
            }}
          />
          {showMinMax && <Area type="monotone" dataKey="min" stackId="mm" stroke="none" fill="transparent" fillOpacity={0} activeDot={false} isAnimationActive={false} />}
          {showMinMax && <Area type="monotone" dataKey="mmBand" stackId="mm" stroke="none" fill="#fdba74" fillOpacity={0.2} activeDot={false} isAnimationActive={false} />}
          {showIqr && <Area type="monotone" dataKey="p25" stackId="iqr" stroke="none" fill="transparent" fillOpacity={0} activeDot={false} isAnimationActive={false} />}
          {showIqr && <Area type="monotone" dataKey="iqrBand" stackId="iqr" stroke="none" fill="#5eead4" fillOpacity={0.3} activeDot={false} isAnimationActive={false} />}
          {showStd && <Area type="monotone" dataKey="stdBase" stackId="std" stroke="none" fill="transparent" fillOpacity={0} activeDot={false} isAnimationActive={false} />}
          {showStd && <Area type="monotone" dataKey="stdBand" stackId="std" stroke="none" fill="#93c5fd" fillOpacity={0.35} activeDot={false} isAnimationActive={false} />}
          {showMean && (
            <Line type="monotone" dataKey="mean" stroke="#60a5fa" strokeWidth={2} dot={false} isAnimationActive={false} />
          )}
          {showMedian && (
            <Line type="monotone" dataKey="median" stroke="#a855f7" strokeWidth={2} strokeDasharray="6 3" dot={false} isAnimationActive={false} />
          )}
          {referenceDate && (
            <ReferenceLine x={referenceDate} stroke="#f87171" strokeDasharray="4 3" strokeWidth={1.5} />
          )}
        </ComposedChart>
      </ResponsiveContainer>
      </div>
    </div>
  );
};

export default RasterStatsChart;
