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
const LegendItem: React.FC<{ name: string; color: string; band?: number; dash?: string; width?: number }> = ({ name, color, band, dash, width = 2 }) => (
  <span className="flex items-center gap-1.5 whitespace-nowrap">
    <svg width={20} height={10} aria-hidden="true">
      {band !== undefined
        ? <rect width={20} height={10} rx={2} fill={color} fillOpacity={band} />
        : <line x1={0} y1={5} x2={20} y2={5} stroke={color} strokeWidth={width} strokeDasharray={dash} />}
    </svg>
    {name}
  </span>
);

const RasterStatsChart: React.FC<RasterStatsChartProps> = ({
  stats, dataTypeName, dataTypeUnit, isWaterLevel, referenceDate
}) => {
  // Concentrations are skewed: a few high wells make a standard deviation band that goes below zero, so water
  // quality starts with the median and the middle half of the wells
  const [showStd, setShowStd] = useState(isWaterLevel);
  const [showMedian, setShowMedian] = useState(!isWaterLevel);
  const [showIqr, setShowIqr] = useState(!isWaterLevel);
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
        // Stacked band data: base + height. Zero out hidden bands so they don't affect Y domain.
        mmBase: showMinMax ? s.min : 0,
        mmBand: showMinMax ? s.max - s.min : 0,
        iqrBase: showIqr ? s.p25 : 0,
        iqrBand: showIqr ? s.p75 - s.p25 : 0,
        stdBase: showStd ? stdLow : 0,
        stdBand: showStd ? stdHigh - stdLow : 0,
      };
    }),
  [stats, showStd, showIqr, showMinMax]);

  const [chartH, setChartH] = useState(0);
  const yAxis = useMemo(() => {
    let lo = Infinity, hi = -Infinity;
    for (const d of chartData) {
      // Mean is always shown
      lo = Math.min(lo, d.mean);
      hi = Math.max(hi, d.mean);
      if (showMedian) { lo = Math.min(lo, d.median); hi = Math.max(hi, d.median); }
      if (showStd) { lo = Math.min(lo, d.stdBase); hi = Math.max(hi, d.stdBase + d.stdBand); }
      if (showIqr) { lo = Math.min(lo, d.p25); hi = Math.max(hi, d.p75); }
      if (showMinMax) { lo = Math.min(lo, d.min); hi = Math.max(hi, d.max); }
    }
    return niceAxis(lo, hi, stepsForHeight(chartH));
  }, [chartData, showStd, showMedian, showIqr, showMinMax, chartH]);

  const xTicks = useMemo(() =>
    chartData.length === 0 ? [] : yearTicks(chartData[0].date, chartData[chartData.length - 1].date),
  [chartData]);

  if (chartData.length === 0) return <div className="text-sm text-[var(--text-faint)] p-4">No statistics available.</div>;

  return (
    <div className="w-full h-full relative flex flex-col">
      {/* What is showing now, beside the settings button. The bands' opacities are a little above the chart's, to read at this size */}
      <div className="flex flex-wrap gap-x-4 gap-y-1 pl-3 pr-8 pt-1 pb-2 text-[11px] text-[var(--text-dim)]">
        <LegendItem name="Mean" color="#60a5fa" />
        {showStd && <LegendItem name="Mean ± standard deviation" color="#93c5fd" band={0.5} />}
        {showMedian && <LegendItem name="Median" color="#c084fc" dash="4 2" width={1.5} />}
        {showIqr && <LegendItem name="25th to 75th percentile" color="#5eead4" band={0.45} />}
        {showMinMax && <LegendItem name="Lowest to highest" color="#fdba74" band={0.35} />}
        {referenceDate && <LegendItem name="Date of the map" color="#f87171" dash="4 3" width={1.5} />}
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
            <label className="flex items-center gap-2 cursor-pointer text-xs text-[var(--text-dim)]">
              <input type="checkbox" checked={showStd} onChange={e => setShowStd(e.target.checked)} className="accent-blue-500 rounded" />
              Mean ± Std Dev
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-xs text-[var(--text-dim)]">
              <input type="checkbox" checked={showMedian} onChange={e => setShowMedian(e.target.checked)} className="accent-purple-500 rounded" />
              Median
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-xs text-[var(--text-dim)]" title="Interquartile range: the spread of the middle half of the values, from the 25th to the 75th percentile">
              <input type="checkbox" checked={showIqr} onChange={e => setShowIqr(e.target.checked)} className="accent-teal-500 rounded" />
              P25–P75 (IQR)
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-xs text-[var(--text-dim)]">
              <input type="checkbox" checked={showMinMax} onChange={e => setShowMinMax(e.target.checked)} className="accent-orange-500 rounded" />
              Min–Max
            </label>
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
                  <div className="text-blue-700 font-medium">Mean: {d.mean} {dataTypeUnit}</div>
                  {showStd && <div className="text-blue-400">Std Dev: ±{d.std.toFixed(1)}</div>}
                  {showMedian && <div className="text-purple-600">Median: {d.median}</div>}
                  {showIqr && <div className="text-teal-600">P25–P75: {d.p25} – {d.p75}</div>}
                  {showMinMax && <div className="text-orange-600">Min–Max: {d.min} – {d.max}</div>}
                </div>
              );
            }}
          />
          <Area type="monotone" dataKey="mmBase" stackId="mm" stroke="none" fill="transparent" fillOpacity={0} isAnimationActive={false} />
          <Area type="monotone" dataKey="mmBand" stackId="mm" stroke="none" fill="#fdba74" fillOpacity={showMinMax ? 0.2 : 0} isAnimationActive={false} />
          <Area type="monotone" dataKey="iqrBase" stackId="iqr" stroke="none" fill="transparent" fillOpacity={0} isAnimationActive={false} />
          <Area type="monotone" dataKey="iqrBand" stackId="iqr" stroke="none" fill="#5eead4" fillOpacity={showIqr ? 0.3 : 0} isAnimationActive={false} />
          <Area type="monotone" dataKey="stdBase" stackId="std" stroke="none" fill="transparent" fillOpacity={0} isAnimationActive={false} />
          <Area type="monotone" dataKey="stdBand" stackId="std" stroke="none" fill="#93c5fd" fillOpacity={showStd ? 0.35 : 0} isAnimationActive={false} />
          <Line type="monotone" dataKey="mean" stroke="#60a5fa" strokeWidth={2} dot={false} isAnimationActive={false} />
          {showMedian && (
            <Line type="monotone" dataKey="median" stroke="#c084fc" strokeWidth={1.5} strokeDasharray="4 2" dot={false} isAnimationActive={false} />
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
