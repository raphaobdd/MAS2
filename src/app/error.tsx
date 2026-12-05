"use client";
export default function ErrorPage({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <div className="panel setting-panel">
      <h1>Service unavailable</h1>
      <p>
        We could not load the operational data. Check the database connection
        and try again.
      </p>
      <button className="primary-btn" type="button" onClick={reset}>
        Retry
      </button>
    </div>
  );
}
