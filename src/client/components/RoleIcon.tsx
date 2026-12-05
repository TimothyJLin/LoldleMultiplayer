import { Role } from '../../shared/types.js';

export function RoleIcon({
  role,
  className = 'w-4 h-4',
}: {
  role: Role;
  className?: string;
}) {
  switch (role) {
    case 'TOP':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className}>
          <path
            d="M4 4H17L14 7H7V14L4 17V4Z"
            fill="currentColor"
          />
          <path
            d="M20 20H9L12 17H17V12L20 9V20Z"
            fill="currentColor"
            opacity="0.35"
          />
          <rect x="10" y="10" width="4" height="4" fill="currentColor" opacity="0.55" />
        </svg>
      );
    case 'JGL':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className}>
          <path
            d="M12 3C9.5 6.5 8 9.2 8 12.2C8 14.8 9.8 16.5 12 18C14.2 16.5 16 14.8 16 12.2C16 9.2 14.5 6.5 12 3Z"
            fill="currentColor"
          />
          <path
            d="M5 11C5 15 7.5 18.2 11 20C8.8 17.5 8.5 15 8.5 13.5C7 13 5.8 12.2 5 11Z"
            fill="currentColor"
            opacity="0.65"
          />
          <path
            d="M19 11C19 15 16.5 18.2 13 20C15.2 17.5 15.5 15 15.5 13.5C17 13 18.2 12.2 19 11Z"
            fill="currentColor"
            opacity="0.65"
          />
        </svg>
      );
    case 'MID':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className}>
          <path d="M4 17L17 4H20V7L7 20H4V17Z" fill="currentColor" />
          <path d="M4 4H10L4 10V4Z" fill="currentColor" opacity="0.35" />
          <path d="M20 20H14L20 14V20Z" fill="currentColor" opacity="0.35" />
        </svg>
      );
    case 'BOT':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className}>
          <path
            d="M20 20H7L10 17H17V10L20 7V20Z"
            fill="currentColor"
          />
          <path
            d="M4 4H15L12 7H7V12L4 15V4Z"
            fill="currentColor"
            opacity="0.35"
          />
          <rect x="10" y="10" width="4" height="4" fill="currentColor" opacity="0.55" />
        </svg>
      );
    case 'SUP':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className}>
          <path
            d="M12 4L15 8.5L21 7.5L17.5 13L12 20L6.5 13L3 7.5L9 8.5L12 4Z"
            fill="currentColor"
          />
          <circle cx="12" cy="12" r="2" fill="#070B14" />
        </svg>
      );
  }
}
