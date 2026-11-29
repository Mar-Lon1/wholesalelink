export default function BrandLogo({ variant = 'light', className = '' }) {
  const isDark = variant === 'dark';

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width="30"
        height="30"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M17.5 29C17.5 18 11.5 10.5 4.5 9.5C4.5 18.5 9.5 26 17.5 29Z"
          fill="#68C84F"
        />
        <path
          d="M18.5 29C18.5 16.5 24.5 8.5 31.5 7.5C31.5 17.5 26.5 25.5 18.5 29Z"
          fill={isDark ? '#32B35B' : '#167943'}
        />
        <path
          d="M18 30.5C18 22 18 15 18 10.5"
          stroke={isDark ? '#8EE078' : '#0F5A31'}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
      <span
        className={`font-extrabold tracking-tight text-lg leading-none ${
          isDark ? 'text-white' : 'text-brand-forest'
        }`}
      >
        Wholesale<span className={isDark ? 'text-brand-accent' : 'text-brand'}>Link</span>
      </span>
    </span>
  );
}
