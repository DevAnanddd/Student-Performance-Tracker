import React from 'react';

interface IconProps {
  className?: string;
}

export const OverviewIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <rect x="2.5" y="2.5" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.5" />
    <rect x="11.5" y="2.5" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.5" />
    <rect x="2.5" y="11.5" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.5" />
    <rect x="11.5" y="11.5" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

export const StudentsIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <circle cx="8" cy="6.5" r="3" stroke="currentColor" strokeWidth="1.5" />
    <path d="M2.5 16.5C2.5 13.7 4.9 11.5 8 11.5C11.1 11.5 13.5 13.7 13.5 16.5" stroke="currentColor" strokeWidth="1.5" />
    <circle cx="14.5" cy="7.5" r="2.2" stroke="currentColor" strokeWidth="1.4" />
    <path d="M15 11.8C16.8 12.2 18 13.8 18 16" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);

export const FacultyIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <circle cx="10" cy="6" r="3.2" stroke="currentColor" strokeWidth="1.5" />
    <path d="M4 17C4 13.8 6.7 11.5 10 11.5C13.3 11.5 16 13.8 16 17" stroke="currentColor" strokeWidth="1.5" />
    <path d="M14.5 3.5H17.5V6.5" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);

export const AttendanceIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <rect x="3" y="4" width="14" height="13" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
    <path d="M6.5 2.5V5.5M13.5 2.5V5.5M3 8H17" stroke="currentColor" strokeWidth="1.5" />
    <path d="M7 12.5L9.2 14.5L13.5 10.5" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

export const AcademicsIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M3.5 4.5H9.5V16H3.5V4.5Z" stroke="currentColor" strokeWidth="1.5" />
    <path d="M10.5 4.5H16.5V16H10.5V4.5Z" stroke="currentColor" strokeWidth="1.5" />
    <path d="M5.5 8H7.5M5.5 11H7.5M12.5 8H14.5M12.5 11H14.5" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);

export const AnalyticsIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M3 16.5H17" stroke="currentColor" strokeWidth="1.5" />
    <rect x="4.5" y="10.5" width="2.5" height="6" stroke="currentColor" strokeWidth="1.4" />
    <rect x="8.8" y="7" width="2.5" height="9.5" stroke="currentColor" strokeWidth="1.4" />
    <rect x="13.1" y="3.5" width="2.5" height="13" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);

export const StructureIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <rect x="7" y="2.5" width="6" height="4" rx="0.8" stroke="currentColor" strokeWidth="1.5" />
    <rect x="2" y="13.5" width="5" height="4" rx="0.8" stroke="currentColor" strokeWidth="1.5" />
    <rect x="13" y="13.5" width="5" height="4" rx="0.8" stroke="currentColor" strokeWidth="1.5" />
    <path d="M10 6.5V10M4.5 13.5V10H15.5V13.5" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

export const ReportsIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M4.5 2.5H12.5L15.5 5.5V17.5H4.5V2.5Z" stroke="currentColor" strokeWidth="1.5" />
    <path d="M12 2.5V6H15.5" stroke="currentColor" strokeWidth="1.5" />
    <path d="M7 9.5H13M7 12.5H13M7 15H10.5" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);

export const BellIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M5.5 8.5C5.5 5.8 7.5 3.8 10 3.8C12.5 3.8 14.5 5.8 14.5 8.5V13L16.2 14.8H3.8L5.5 13V8.5Z" stroke="currentColor" strokeWidth="1.5" />
    <path d="M8.5 15.2C8.8 16.2 9.3 16.8 10 16.8C10.7 16.8 11.2 16.2 11.5 15.2" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

export const SettingsIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <circle cx="10" cy="10" r="2.7" stroke="currentColor" strokeWidth="1.5" />
    <path d="M10 2.5V4.5M10 15.5V17.5M2.5 10H4.5M15.5 10H17.5M4.7 4.7L6.1 6.1M13.9 13.9L15.3 15.3M15.3 4.7L13.9 6.1M6.1 13.9L4.7 15.3" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

export const SearchIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <circle cx="8.8" cy="8.8" r="5.3" stroke="currentColor" strokeWidth="1.5" />
    <path d="M13 13L17 17" stroke="currentColor" strokeWidth="1.6" />
  </svg>
);

export const CalendarIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <rect x="3" y="4" width="14" height="13" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
    <path d="M6.5 2.5V5M13.5 2.5V5M3 8.2H17" stroke="currentColor" strokeWidth="1.5" />
    <rect x="6.5" y="10.8" width="2.5" height="2.5" fill="currentColor" />
  </svg>
);

export const MenuIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M3 5.5H17M3 10H17M3 14.5H17" stroke="currentColor" strokeWidth="1.6" />
  </svg>
);

export const CloseIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M5 5L15 15M15 5L5 15" stroke="currentColor" strokeWidth="1.6" />
  </svg>
);

export const DownloadIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M10 3V13M10 13L6.5 9.5M10 13L13.5 9.5" stroke="currentColor" strokeWidth="1.5" />
    <path d="M3.5 14.5V16.8H16.5V14.5" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

export const LogoutIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M8.5 3.5H4V16.5H8.5" stroke="currentColor" strokeWidth="1.5" />
    <path d="M12.5 6.5L16.5 10L12.5 13.5M16 10H7.5" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);
