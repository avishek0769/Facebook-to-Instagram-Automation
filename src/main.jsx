import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

const dateTime = (value) =>
    value
        ? new Intl.DateTimeFormat("en-IN", {
              timeZone: "Asia/Kolkata",
              dateStyle: "medium",
              timeStyle: "short",
          }).format(new Date(value))
        : "—";

function Status({ value }) {
    const color =
        {
            published: "green",
            failed: "red",
            processing: "blue",
            pending: "gray",
        }[value] || "gray";
    return (
        <span className={`status status-${color}`}>
            <i />
            {value || "unknown"}
        </span>
    );
}

function App() {
    const [overview, setOverview] = useState(null);
    const [jobs, setJobs] = useState([]);
    const [selected, setSelected] = useState(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState("");

    async function refresh(silent = false) {
        if (!silent) setLoading(true);
        try {
            const [summaryResponse, jobsResponse] = await Promise.all([
                fetch("/api/overview"),
                fetch("/api/jobs?limit=100"),
            ]);
            if (!summaryResponse.ok || !jobsResponse.ok)
                throw new Error("Dashboard API is unavailable");
            const summary = await summaryResponse.json();
            const history = await jobsResponse.json();
            setOverview(summary);
            setJobs(history.jobs || []);
            setSelected((old) =>
                old
                    ? history.jobs.find((job) => job._id === old._id) || old
                    : null,
            );
        } catch (error) {
            setNotice(error.message);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        refresh();
        const timer = setInterval(() => refresh(true), 5000);
        return () => clearInterval(timer);
    }, []);

    async function trigger() {
        setBusy(true);
        setNotice("");
        try {
            const response = await fetch("/api/publish", { method: "POST" });
            const data = await response.json();
            if (!response.ok)
                throw new Error(data.error || "Could not start publishing");
            setNotice("Publishing started. Progress will appear here.");
            await refresh(true);
        } catch (error) {
            setNotice(error.message);
        } finally {
            setBusy(false);
        }
    }

    const nextSlot = (name) => overview?.nextSchedules?.[name];

    return (
        <main className="shell">
            <header className="topbar">
                <a className="brand" href="#">
                    <span className="brand-mark">rr</span>
                    <span>
                        Facebook to Instagram Automation
                        <small>publishing console</small>
                    </span>
                </a>
                <div className="top-actions">
                    <span className="live">
                        <i /> Scheduler active
                    </span>
                    <button
                        className="icon-button"
                        onClick={() => refresh()}
                        aria-label="Refresh dashboard"
                        title="Refresh"
                    >
                        ↻
                    </button>
                </div>
            </header>

            <section className="hero">
                <div>
                    <p className="eyebrow">INSTAGRAM · REELS</p>
                    <h1>
                        Your publishing queue,
                        <br />
                        <em>in good rhythm.</em>
                    </h1>
                    <p className="hero-copy">
                        Two quiet handoffs a day. Every post, tracked from
                        source to published.
                    </p>
                </div>
                <div className="hero-actions">
                    <span className="timezone">◷ &nbsp;Asia / Kolkata</span>
                    <button
                        className="primary-button"
                        onClick={trigger}
                        disabled={busy || overview?.remainingLinks === 0}
                    >
                        {busy ? "Starting…" : "↗  Publish next video"}
                    </button>
                </div>
                <div className="hero-orbit orbit-one" />
                <div className="hero-orbit orbit-two" />
                <span className="hero-spark">✳</span>
            </section>

            {notice && (
                <div className="notice" role="status">
                    <span>{notice}</span>
                    <button onClick={() => setNotice("")}>×</button>
                </div>
            )}

            <section className="schedule-section">
                <div className="section-heading">
                    <div>
                        <p className="eyebrow">ON THE CALENDAR</p>
                        <h2>Coming up</h2>
                    </div>
                    <span className="subtle">
                        Times are chosen daily · GMT+5:30
                    </span>
                </div>
                <div className="schedule-grid">
                    {["morning", "evening"].map((slot) => (
                        <article className="schedule-card" key={slot}>
                            <div className={`schedule-icon ${slot}`}>
                                {slot === "morning" ? "☼" : "☾"}
                            </div>
                            <div className="schedule-info">
                                <span className="schedule-label">
                                    {slot} edition
                                </span>
                                <strong>
                                    {nextSlot(slot)
                                        ? dateTime(nextSlot(slot).scheduledFor)
                                        : "No time scheduled"}
                                </strong>
                                <small>
                                    {slot === "morning"
                                        ? "Between 9:00 and 10:00"
                                        : "Between 6:00 and 7:00"}
                                </small>
                            </div>
                            <span className="schedule-arrow">↗</span>
                        </article>
                    ))}
                </div>
            </section>

            <section className="stats-grid">
                <article className="stat-card">
                    <span>Links in queue</span>
                    <strong>{overview?.remainingLinks ?? "—"}</strong>
                    <small>waiting to be shared</small>
                    <b className="stat-symbol">↗</b>
                </article>
                <article className="stat-card">
                    <span>Published</span>
                    <strong>{overview?.totalPublished ?? "—"}</strong>
                    <small>reels sent to Instagram</small>
                    <b className="stat-symbol mint">✳</b>
                </article>
                <article className="stat-card">
                    <span>Needs a look</span>
                    <strong>{overview?.totalFailed ?? "—"}</strong>
                    <small>failed attempts to inspect</small>
                    <b className="stat-symbol rose">!</b>
                </article>
                <article className="stat-card active-stat">
                    <span>In progress</span>
                    <strong>
                        {overview?.processingJob ? "Working" : "All clear"}
                    </strong>
                    <small>
                        {overview?.processingJob?.currentStage?.replaceAll(
                            "_",
                            " ",
                        ) || "No active publishing job"}
                    </small>
                    <b className="pulse-dot" />
                </article>
            </section>

            <section className="history-section">
                <div className="section-heading">
                    <div>
                        <p className="eyebrow">THE PAPER TRAIL</p>
                        <h2>Publishing history</h2>
                    </div>
                    <span className="subtle">
                        {jobs.length} recent attempts
                    </span>
                </div>
                <div className="table-wrap">
                    <table>
                        <thead>
                            <tr>
                                <th>Facebook source</th>
                                <th>Caption</th>
                                <th>Status</th>
                                <th>Stage</th>
                                <th>Scheduled</th>
                                <th>Published</th>
                                <th>Instagram ID</th>
                            </tr>
                        </thead>
                        <tbody>
                            {jobs.map((job) => (
                                <tr
                                    key={job._id}
                                    onClick={() => setSelected(job)}
                                    className="job-row"
                                >
                                    <td>
                                        <span className="url-cell">
                                            {job.facebookUrl}
                                        </span>
                                        <small>Attempt {job.attempt}</small>
                                    </td>
                                    <td>
                                        <span className="caption-cell">
                                            {job.caption || "—"}
                                        </span>
                                    </td>
                                    <td>
                                        <Status value={job.status} />
                                    </td>
                                    <td>
                                        <span className="stage-cell">
                                            {job.currentStage?.replaceAll(
                                                "_",
                                                " ",
                                            )}
                                        </span>
                                    </td>
                                    <td>{dateTime(job.scheduledFor)}</td>
                                    <td>
                                        {job.status === "published"
                                            ? dateTime(job.completedAt)
                                            : "—"}
                                    </td>
                                    <td>{job.instagramMediaId || "—"}</td>
                                </tr>
                            ))}
                            {!jobs.length && (
                                <tr>
                                    <td colSpan="7" className="empty-state">
                                        {loading
                                            ? "Gathering your publishing history…"
                                            : "No publishing attempts yet. Your queue is ready when you are."}
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </section>
            <footer>
                <span>
                    Facebook to Instagram Automation <i>·</i> local publishing
                    console
                </span>
                <span>Updates every 5 seconds</span>
            </footer>

            {selected && (
                <div
                    className="modal-backdrop"
                    onClick={() => setSelected(null)}
                >
                    <article
                        className="detail-panel"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="detail-top">
                            <div>
                                <p className="eyebrow">
                                    ATTEMPT {selected.attempt}
                                </p>
                                <h2>Job details</h2>
                            </div>
                            <button
                                className="icon-button"
                                onClick={() => setSelected(null)}
                                aria-label="Close"
                            >
                                ×
                            </button>
                        </div>
                        <div className="detail-status">
                            <Status value={selected.status} />
                            <span>
                                {selected.currentStage?.replaceAll("_", " ")}
                            </span>
                        </div>
                        <Detail
                            label="Facebook URL"
                            value={selected.facebookUrl}
                            link
                        />
                        <Detail
                            label="Original caption"
                            value={selected.caption || "No caption found"}
                        />
                        <Detail
                            label="Original video"
                            value={selected.originalVideoUrl || "—"}
                            link
                        />
                        <Detail
                            label="Scheduled for"
                            value={dateTime(selected.scheduledFor)}
                        />
                        <Detail
                            label="Started"
                            value={dateTime(selected.startedAt)}
                        />
                        <Detail
                            label="Completed"
                            value={dateTime(selected.completedAt)}
                        />
                        <Detail
                            label="Instagram media ID"
                            value={selected.instagramMediaId || "—"}
                        />
                        {selected.errorMessage && (
                            <div className="error-box">
                                <strong>What needs attention</strong>
                                <p>{selected.errorMessage}</p>
                            </div>
                        )}
                    </article>
                </div>
            )}
        </main>
    );
}

function Detail({ label, value, link = false }) {
    return (
        <div className="detail-row">
            <label>{label}</label>
            <div>
                {link && value !== "—" && value ? (
                    <a href={value} target="_blank" rel="noreferrer">
                        {value}
                    </a>
                ) : (
                    value
                )}
            </div>
        </div>
    );
}

createRoot(document.getElementById("root")).render(<App />);
