import React from 'react';

interface BrandIconProps {
  className?: string;
  size?: number;
  iconId?: string;
  showContainer?: boolean;
}

/**
 * Currency Sigil - The permanent, ultra-minimalist brand emblem for Personal Finance
 */
export const BrandIcon: React.FC<BrandIconProps> = ({
  className = 'w-full h-full',
  size,
  showContainer = true,
}) => {
  const sizeStyle = size ? { width: size, height: size } : undefined;

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={sizeStyle}
    >
      <defs>
        <linearGradient id="brandSigilGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#10B981" />
        </linearGradient>
      </defs>

      {showContainer && (
        <>
          <rect width="48" height="48" rx="12" fill="#18181B" stroke="#27272A" strokeWidth="1.5" />
          <rect width="46" height="46" x="1" y="1" rx="11" fill="none" stroke="#10B981" strokeWidth="0.75" strokeOpacity="0.25" />
        </>
      )}

      <path
        d="M24 12V36M28 16.5H21.5C19.2909 16.5 17.5 18.2909 17.5 20.5C17.5 22.7091 19.2909 24.5 21.5 24.5H26.5C28.7091 24.5 30.5 26.2909 30.5 28.5C30.5 30.7091 28.7091 32.5 26.5 32.5H19.5"
        stroke="url(#brandSigilGrad)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export type BrandIconId = 'currency_sigil';

