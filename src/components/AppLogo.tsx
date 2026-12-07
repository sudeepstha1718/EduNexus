import React from 'react';

interface AppLogoProps {
  size?: number;
  className?: string;
  showText?: boolean;
  textClassName?: string;
  subtitle?: string;
}

/**
 * AppLogo Component
 * Clean geometric royal-indigo graduation mortarboard crest matching the modern aesthetic.
 */
export const AppLogo: React.FC<AppLogoProps> = ({
  size = 32,
  className = '',
  showText = false,
  textClassName = '',
  subtitle,
}) => {
  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      {/* Geometric Indigo Graduation Cap Crest */}
      <div
        className="relative shrink-0 flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        <svg
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full transition-transform duration-200 hover:scale-105"
        >
          <defs>
            <linearGradient id="crestIndigoMain" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#635BFF" />
              <stop offset="100%" stopColor="#4338CA" />
            </linearGradient>
            <linearGradient id="crestIndigoDeep" x1="16" y1="28" x2="48" y2="56" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#4F46E5" />
              <stop offset="100%" stopColor="#312E81" />
            </linearGradient>
          </defs>

          {/* Upper Mortarboard Diamond */}
          <path
            d="M32 7L57 22L32 37L7 22L32 7Z"
            fill="url(#crestIndigoMain)"
          />

          {/* Clean Center Diamond Aperture Accent */}
          <path
            d="M32 15L41 22L32 29L23 22L32 15Z"
            fill="#FFFFFF"
            fillOpacity="0.96"
          />
          <circle cx="32" cy="22" r="2.6" fill="#524EE2" />

          {/* Lower Scholar Collar / Cap Base */}
          <path
            d="M17 31.5V43.5C17 45.2 23.7 51 32 51C40.3 51 47 45.2 47 43.5V31.5L32 40.5L17 31.5Z"
            fill="url(#crestIndigoDeep)"
          />

          {/* Side Tassel Accent */}
          <path
            d="M52 25V41"
            stroke="#524EE2"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <circle cx="52" cy="43.5" r="2.8" fill="#635BFF" />
        </svg>
      </div>

      {/* Brand Typography (Optional) */}
      {showText && (
        <div className="flex flex-col justify-center leading-none">
          <div className="flex items-center tracking-tight">
            <span
              className={`font-display font-extrabold text-lg sm:text-xl tracking-tight text-[var(--ink)] ${textClassName}`}
            >
              Edu<span className="text-[var(--accent)]">Nexus</span>
            </span>
          </div>
          {subtitle && (
            <span className="text-[10.5px] font-semibold tracking-wide text-[var(--ink-muted)] mt-0.5">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
