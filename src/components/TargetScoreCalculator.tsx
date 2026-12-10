import React, { useEffect, useState } from 'react';
import { StatusBadge } from './StatusBadge';

interface TargetScoreCalculatorProps {
  defaultCurrentAvg?: number;
  subjectLabel?: string;
  compact?: boolean;
}

const STORAGE_KEY = 'acadpulse_target_calc_v1';

export const TargetScoreCalculator: React.FC<TargetScoreCalculatorProps> = ({
  defaultCurrentAvg,
  subjectLabel,
  compact = false,
}) => {
  const [currentAvg, setCurrentAvg] = useState<string>(() => {
    if (defaultCurrentAvg !== undefined) return String(Math.round(defaultCurrentAvg * 10) / 10);
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return String(JSON.parse(saved).currentAvg ?? 74);
    } catch {
      // ignore
    }
    return '74';
  });

  const [completedWeight, setCompletedWeight] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return String(JSON.parse(saved).completedWeight ?? 70);
    } catch {
      // ignore
    }
    return '70';
  });

  const [targetPct, setTargetPct] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return String(JSON.parse(saved).targetPct ?? 85);
    } catch {
      // ignore
    }
    return '85';
  });

  const [upcomingMaxMarks, setUpcomingMaxMarks] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return String(JSON.parse(saved).upcomingMaxMarks ?? 100);
    } catch {
      // ignore
    }
    return '100';
  });

  useEffect(() => {
    if (defaultCurrentAvg !== undefined && Number.isFinite(defaultCurrentAvg)) {
      setCurrentAvg(String(Math.round(defaultCurrentAvg * 10) / 10));
    }
  }, [defaultCurrentAvg]);

  const safeCurrent = Math.min(100, Math.max(0, Number(currentAvg) || 0));
  const safeCompleted = Math.min(95, Math.max(5, Number(completedWeight) || 70));
  const safeTarget = Math.min(100, Math.max(1, Number(targetPct) || 85));
  const safeMax = Math.max(10, Number(upcomingMaxMarks) || 100);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          currentAvg: safeCurrent,
          completedWeight: safeCompleted,
          targetPct: safeTarget,
          upcomingMaxMarks: safeMax,
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [safeCurrent, safeCompleted, safeTarget, safeMax]);

  const remainingWeight = Math.max(1, 100 - safeCompleted);
  const requiredUpcomingPct =
    Math.round(((safeTarget * 100 - safeCurrent * safeCompleted) / remainingWeight) * 10) / 10;
  const clampedMarks = Math.round(((Math.max(0, requiredUpcomingPct) / 100) * safeMax) * 10) / 10;

  let feasibility: { label: string; tone: 'emerald' | 'amber' | 'rose' } = {
    label: 'Achievable',
    tone: 'emerald',
  };
  if (requiredUpcomingPct <= 0) {
    feasibility = { label: 'Target Secured', tone: 'emerald' };
  } else if (requiredUpcomingPct > 100) {
    feasibility = { label: 'Exceeds 100% Cap', tone: 'rose' };
  } else if (requiredUpcomingPct > 88) {
    feasibility = { label: 'Stretch Target', tone: 'amber' };
  }

  return (
    <div className="acad-card p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[11px] font-mono-num uppercase tracking-wider text-[#10B981]">
            What-If Simulation
          </div>
          <h3 className="font-display text-base font-bold text-[#F3F4F6] mt-0.5">
            Target Score Calculator{subjectLabel ? ` · ${subjectLabel}` : ''}
          </h3>
        </div>
        <StatusBadge label={feasibility.label} tone={feasibility.tone} />
      </div>

      <div className={`grid ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'} gap-3 text-xs`}>
        <div>
          <label className="block text-[#9CA3AF] mb-1">Current Score (%)</label>
          <input
            type="number"
            min={0}
            max={100}
            step={0.5}
            value={currentAvg}
            onChange={(e) => setCurrentAvg(e.target.value)}
            onBlur={() => setCurrentAvg(String(safeCurrent))}
            className="w-full px-2.5 py-1.5 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px] font-mono-num"
          />
        </div>
        <div>
          <label className="block text-[#9CA3AF] mb-1">Completed Weight (%)</label>
          <input
            type="number"
            min={5}
            max={95}
            value={completedWeight}
            onChange={(e) => setCompletedWeight(e.target.value)}
            onBlur={() => setCompletedWeight(String(safeCompleted))}
            className="w-full px-2.5 py-1.5 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px] font-mono-num"
          />
        </div>
        <div>
          <label className="block text-[#9CA3AF] mb-1">Target Overall (%)</label>
          <input
            type="number"
            min={1}
            max={100}
            step={0.5}
            value={targetPct}
            onChange={(e) => setTargetPct(e.target.value)}
            onBlur={() => setTargetPct(String(safeTarget))}
            className="w-full px-2.5 py-1.5 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px] font-mono-num"
          />
        </div>
        <div>
          <label className="block text-[#9CA3AF] mb-1">Upcoming Exam Max</label>
          <input
            type="number"
            min={10}
            max={500}
            value={upcomingMaxMarks}
            onChange={(e) => setUpcomingMaxMarks(e.target.value)}
            onBlur={() => setUpcomingMaxMarks(String(safeMax))}
            className="w-full px-2.5 py-1.5 bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[6px] font-mono-num"
          />
        </div>
      </div>

      <div className="acad-card-subtle p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="text-[11px] text-[#9CA3AF]">
            Minimum Needed in Remaining {remainingWeight}% Weightage
          </div>
          <div className="font-mono-num text-xl font-bold text-[#F3F4F6] mt-0.5">
            {requiredUpcomingPct <= 0
              ? `0 / ${safeMax} (0%)`
              : requiredUpcomingPct > 100
              ? `${requiredUpcomingPct}% (>${safeMax} marks)`
              : `${clampedMarks} / ${safeMax} marks (${requiredUpcomingPct}%)`}
          </div>
        </div>
        <div className="text-[11px] text-[#9CA3AF] font-mono-num">
          Formula: ({safeTarget}% × 100 − {safeCurrent}% × {safeCompleted}) / {remainingWeight}
        </div>
      </div>
    </div>
  );
};
