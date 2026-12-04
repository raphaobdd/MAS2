"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";

type Job = {
  id: string;
  kind: string;
  status: string;
  error: string | null;
  createdAt: string;
  result: Record<string, string> | null;
};

export function JobsPage() {
  const { data: session, isPending } = authClient.useSession();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!session) return;
    let active = true;
    fetch("/api/resources/jobs")
      .then((response) => response.json())
      .then((result) => {
        if (!active) return;
        if (Array.isArray(result)) setJobs(result);
        else setError(result.error ?? "Failed to load jobs");
      })
      .catch((cause) => {
        if (active) setError(String(cause));
      });
    return () => {
      active = false;
    };
  }, [session]);
  if (isPending) return <div className="panel setting-panel">Loading…</div>;
  if (!session)
    return (
      <div className="panel setting-panel">
        <h1>Jobs</h1>
        <p>Sign in to see your jobs.</p>
        <Link className="primary-btn" href="/assets">
          Sign in
        </Link>
      </div>
    );
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">LIVE DATA</span>
          <h1>Jobs</h1>
          <p>Report generation and connector imports</p>
        </div>
        <button
          className="small-link"
          type="button"
          onClick={() => window.location.reload()}
        >
          Refresh
        </button>
      </div>
      <div className="panel">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Created</th>
                <th>Kind</th>
                <th>Status</th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((job) => (
                <tr key={job.id}>
                  <td>{new Date(job.createdAt).toLocaleString()}</td>
                  <td>{job.kind}</td>
                  <td>{job.status}</td>
                  <td>{job.error ?? JSON.stringify(job.result ?? {})}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {jobs.length === 0 && <div className="empty-state">No jobs yet.</div>}
        </div>
      </div>
      {error && <output>{error}</output>}
    </>
  );
}
