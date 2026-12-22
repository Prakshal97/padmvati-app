export function BrandMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="h-4.5 w-4.5"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 3L4 8v8l8 5 8-5V8l-8-5z" />
        <path d="M9.5 15V9.5h3.25a1.75 1.75 0 0 1 0 3.5H9.5" />
      </svg>
    </div>
  );
}
