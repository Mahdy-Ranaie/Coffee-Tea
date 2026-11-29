/** Draws a decorative missing-product-image icon without issuing an image request. */
export function ProductImagePlaceholder() {
  return (
    <span
      aria-hidden="true"
      data-product-image-placeholder=""
      className="absolute inset-0 grid place-items-center text-muted-foreground"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="w-1/3 max-w-10"
        focusable="false"
      >
        <rect x="3" y="3" width="18" height="18" rx="3" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <path d="m4 17 5-5 4 4 3-3 4 4" />
      </svg>
    </span>
  );
}
