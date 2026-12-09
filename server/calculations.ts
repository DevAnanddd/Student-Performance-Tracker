export interface GradeRule {
  grade: string;
  minPercentage: number;
  gpaPoint: number;
  label: string;
}

export interface InstitutionConfig {
  institutionName: string;
  attendanceThreshold: number;
  nearThresholdMargin: number;
  defaultPassingPercentage: number;
  gradeScale: GradeRule[];
}

export const DEFAULT_INSTITUTION_CONFIG: InstitutionConfig = {
  institutionName: 'Westbridge Institute of Technology & Management',
  attendanceThreshold: 75,
  nearThresholdMargin: 5, // 70% to <75% is Near Requirement
  defaultPassingPercentage: 40,
  gradeScale: [
    { grade: 'A+', minPercentage: 90, gpaPoint: 10.0, label: 'Outstanding' },
    { grade: 'A', minPercentage: 80, gpaPoint: 9.0, label: 'Excellent' },
    { grade: 'B+', minPercentage: 70, gpaPoint: 8.0, label: 'Very Good' },
    { grade: 'B', minPercentage: 60, gpaPoint: 7.0, label: 'Good' },
    { grade: 'C', minPercentage: 50, gpaPoint: 6.0, label: 'Satisfactory' },
    { grade: 'D', minPercentage: 40, gpaPoint: 5.0, label: 'Pass' },
    { grade: 'F', minPercentage: 0, gpaPoint: 0.0, label: 'Needs Improvement' },
  ],
};

export type AttendanceEligibilityStatus =
  | 'Above Requirement'
  | 'Near Requirement'
  | 'Below Requirement'
  | 'Insufficient Data';

export function calculateAttendancePercentage(attended: number, conducted: number): number | null {
  if (!Number.isFinite(conducted) || conducted <= 0) return null;
  const pct = (attended / conducted) * 100;
  return Math.round(pct * 10) / 10;
}

export function classifyAttendanceStatus(
  attended: number,
  conducted: number,
  threshold = 75,
  nearMargin = 5
): AttendanceEligibilityStatus {
  if (conducted <= 0) return 'Insufficient Data';
  const pct = (attended / conducted) * 100;
  if (pct >= threshold) return 'Above Requirement';
  if (pct >= threshold - nearMargin) return 'Near Requirement';
  return 'Below Requirement';
}

export interface AttendancePrediction {
  attended: number;
  conducted: number;
  currentPercentage: number | null;
  threshold: number;
  status: AttendanceEligibilityStatus;
  classesNeededToReachThreshold: number;
  maxAdditionalAbsencesAllowed: number;
  assumptionNote: string;
}

export function predictAttendance(
  attended: number,
  conducted: number,
  threshold = 75,
  nearMargin = 5
): AttendancePrediction {
  const status = classifyAttendanceStatus(attended, conducted, threshold, nearMargin);
  const currentPercentage = calculateAttendancePercentage(attended, conducted);
  const t = Math.min(Math.max(threshold, 1), 99.9) / 100;

  let classesNeededToReachThreshold = 0;
  let maxAdditionalAbsencesAllowed = 0;

  if (conducted > 0) {
    const ratio = attended / conducted;
    if (ratio < t) {
      // (attended + x) / (conducted + x) >= t  =>  x >= (t*conducted - attended) / (1 - t)
      const needed = (t * conducted - attended) / (1 - t);
      classesNeededToReachThreshold = Math.max(0, Math.ceil(needed - 1e-9));
    } else {
      // attended / (conducted + y) >= t  =>  y <= attended/t - conducted
      const allowed = attended / t - conducted;
      maxAdditionalAbsencesAllowed = Math.max(0, Math.floor(allowed + 1e-9));
    }
  }

  return {
    attended,
    conducted,
    currentPercentage,
    threshold,
    status,
    classesNeededToReachThreshold,
    maxAdditionalAbsencesAllowed,
    assumptionNote:
      'Estimate assumes all upcoming scheduled sessions follow identical attendance-recording rules and carry equal weight.',
  };
}

export function computeGrade(
  percentage: number | null,
  gradeScale: GradeRule[] = DEFAULT_INSTITUTION_CONFIG.gradeScale
): GradeRule {
  if (percentage === null || !Number.isFinite(percentage)) {
    return { grade: 'N/A', minPercentage: 0, gpaPoint: 0, label: 'Not Evaluated' };
  }
  const sorted = [...gradeScale].sort((a, b) => b.minPercentage - a.minPercentage);
  for (const rule of sorted) {
    if (percentage >= rule.minPercentage) return rule;
  }
  return sorted[sorted.length - 1];
}
