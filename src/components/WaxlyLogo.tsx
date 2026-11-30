export function WaxlyLogo({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Rounded collector card frame */}
      <rect
        x="3"
        y="2"
        width="26"
        height="28"
        rx="5"
        className="fill-amber-500/15 stroke-amber-600 dark:fill-amber-400/15 dark:stroke-amber-400"
        strokeWidth="2"
      />
      {/* Stylized minimal "W" / card crest */}
      <path
        d="M8.5 11L12 21L16 13.5L20 21L23.5 11"
        className="stroke-amber-600 dark:stroke-amber-400"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
