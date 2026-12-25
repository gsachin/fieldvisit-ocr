"use client";

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="banner banner-error" role="alert">
      <strong>This page could not load.</strong> Try again, or return to the
      previous page.{" "}
      <button type="button" className="btn" onClick={() => reset()}>
        Try again
      </button>
    </div>
  );
}
