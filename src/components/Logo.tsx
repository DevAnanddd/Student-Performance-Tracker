import React from 'react';

interface LogoProps {
  compact?: boolean;
  showTagline?: boolean;
}

/**
 * Original AcadPulse emblem:
 * Geometric slate badge housing an emerald telemetry pulse waveform.
 */
export const AcadPulseLogo: React.FC<LogoProps> = ({
  compact = false,
  showTagline = false,
}) => {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={compact ? 32 : 36}
        height={compact ? 32 : 36}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect
          width="36"
          height="36"
          rx="8"
          fill="#171A21"
          stroke="#262B36"
          strokeWidth="1.5"
        />
        <path
          d="M6.5 19.5H11.5L14.5 11.5L18.5 25L22 15.5L24.5 19.5H29.5"
          stroke="#10B981"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="29.5" cy="19.5" r="1.8" fill="#F3F4F6" />
      </svg>

      {!compact && (
        <div className="leading-none">
          <div className="font-display text-[18px] font-bold tracking-[-0.025em] text-[#F3F4F6]">
            Acad<span className="text-[#10B981]">Pulse</span>
          </div>
          {showTagline ? (
            <div className="text-[11px] tracking-[0.01em] mt-1 text-[#9CA3AF]">
              Academic Telemetry &amp; Attendance Intelligence
            </div>
          ) : (
            <div className="text-[10px] font-medium uppercase tracking-[0.12em] mt-0.5 text-[#9CA3AF]">
              Institutional Suite
            </div>
          )}
        </div>
      )}
    </div>
  );
};
