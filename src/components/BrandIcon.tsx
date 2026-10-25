import React from 'react';

interface BrandIconProps {
  className?: string;
  size?: number;
  iconId?: string;
  showContainer?: boolean;
}

/**
 * Currency Sigil - Minimalist monochrome/slate emblem for Personal Finance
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
      role="img"
      aria-label="Personal Finance Brand Emblem"
      focusable="false"
      className={className}
      style={sizeStyle}
    >
      {showContainer && (
        <rect
          width="48"
          height="48"
          rx="12"
          fill="#18181B"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1.25"
        />
      )}

      <path
        d="M24 12.5V35.5M28 16.5H21.5C19.2909 16.5 17.5 18.2909 17.5 20.5C17.5 22.7091 19.2909 24.5 21.5 24.5H26.5C28.7091 24.5 30.5 26.2909 30.5 28.5C30.5 30.7091 28.7091 32.5 26.5 32.5H19.5"
        stroke={showContainer ? "#F4F4F5" : "currentColor"}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export type BrandIconId = 'currency_sigil';
