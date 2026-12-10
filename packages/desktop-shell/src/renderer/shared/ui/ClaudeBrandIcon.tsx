export interface ClaudeBrandIconProps {
  readonly size?: number;
  readonly className?: string;
}

export function ClaudeBrandIcon({ size = 14, className = '' }: ClaudeBrandIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path
        d="M12 2.25L13.45 9.15L19.1 5.05L15.05 10.7L21.75 12L15.05 13.3L19.1 18.95L13.45 14.85L12 21.75L10.55 14.85L4.9 18.95L8.95 13.3L2.25 12L8.95 10.7L4.9 5.05L10.55 9.15L12 2.25Z"
        fill="#d97757"
      />
    </svg>
  );
}
