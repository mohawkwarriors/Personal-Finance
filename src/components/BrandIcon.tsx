import React, { useId } from 'react';

interface BrandIconProps {
  className?: string;
  size?: number;
  iconId?: string;
  showContainer?: boolean;
}

/**
 * Currency Sigil - Minimalist midnight-slate & Nordic sage emblem for Personal Finance
 */
export const BrandIcon: React.FC<BrandIconProps> = ({
  className = 'w-full h-full',
  size,
  showContainer = true,
}) => {
  const uid = useId().replace(/:/g, '');
  const bgId = `pf-brand-bg-${uid}`;
  const sageId = `pf-brand-sage-${uid}`;
  const sizeStyle = size ? { width: size, height: size } : undefined;
  const strokePaint = showContainer ? `url(#${sageId})` : 'currentColor';

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Personal Finance Brand Emblem"
      focusable="false"
      className={className}
      style={sizeStyle}
    >
      {showContainer && (
        <defs>
          <linearGradient id={bgId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#192024" />
            <stop offset="100%" stopColor="#0D1114" />
          </linearGradient>
          <linearGradient id={sageId} gradientUnits="userSpaceOnUse" x1="17" y1="11.5" x2="31" y2="36.5">
            <stop offset="0%" stopColor="#86DCB0" />
            <stop offset="100%" stopColor="#4FA87E" />
          </linearGradient>
        </defs>
      )}

      {showContainer && (
        <rect
          width="48"
          height="48"
          rx="12"
          fill={`url(#${bgId})`}
        />
      )}

      <line
        x1="24"
        y1="11.5"
        x2="24"
        y2="36.5"
        stroke={strokePaint}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M28.5 17.6C27.4 16.2 25.6 15.4 23.6 15.4C20.2 15.4 18 17.3 18 19.9C18 22.4 20 23.5 24 24.3C28 25 30 26.3 30 28.9C30 31.5 27.6 32.9 23.9 32.9C21.4 32.9 19.3 32 18.2 30.6"
        fill="none"
        stroke={strokePaint}
        strokeWidth="2.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export type BrandIconId = 'currency_sigil';
