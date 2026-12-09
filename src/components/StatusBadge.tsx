import React from 'react';

interface StatusBadgeProps {
  label: string;
  tone?: 'emerald' | 'amber' | 'rose' | 'slate' | 'neutral';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ label, tone = 'neutral' }) => {
  const styles: Record<string, string> = {
    emerald: 'bg-[#10B981]/12 text-[#34D399] border-[#10B981]/30',
    amber: 'bg-[#F59E0B]/12 text-[#FBBF24] border-[#F59E0B]/30',
    rose: 'bg-[#F43F5E]/12 text-[#FB7185] border-[#F43F5E]/30',
    slate: 'bg-[#262B36] text-[#F3F4F6] border-[#363C4A]',
    neutral: 'bg-[#1D212A] text-[#9CA3AF] border-[#262B36]',
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium border rounded-[6px] whitespace-nowrap ${styles[tone]}`}
    >
      {label}
    </span>
  );
};

export function toneForAttendanceStatus(status: string): 'emerald' | 'amber' | 'rose' | 'neutral' {
  if (status === 'Above Requirement') return 'emerald';
  if (status === 'Near Requirement') return 'amber';
  if (status === 'Below Requirement') return 'rose';
  return 'neutral';
}

export function toneForGrade(grade: string): 'emerald' | 'amber' | 'rose' | 'slate' | 'neutral' {
  if (grade === 'A+' || grade === 'A') return 'emerald';
  if (grade === 'B+' || grade === 'B') return 'slate';
  if (grade === 'C' || grade === 'D') return 'amber';
  if (grade === 'F') return 'rose';
  return 'neutral';
}
