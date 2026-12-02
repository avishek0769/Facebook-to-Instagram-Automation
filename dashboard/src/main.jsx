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
    const styles =
        {
            published: "border-white bg-white text-black font-semibold",
            failed: "border-dashed border-neutral-500 bg-transparent text-neutral-300",
            processing: "border-neutral-400 bg-neutral-900 text-white",
            pending: "border-neutral-800 bg-transparent text-neutral-500",
        }[value] || "border-neutral-800 bg-transparent text-neutral-500";

    return (
        <span
            className={`inline-flex items-center gap-1.5 whitespace-nowrap border px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider ${styles}`}
        >
            <i
                className={`size-1.5 rounded-full ${
                    value === "published"
                        ? "bg-black"
                        : value === "processing"
                          ? "animate-pulse bg-white"
                          : "bg-current"
                }`}
            />
            {value || "unknown"}
        </span>
    );
}

function stageLabel(job) {
    const stage = (job.failedStage || job.currentStage || "unknown").replaceAll("_", " ");
    return job.status === "failed" ? `failed · ${stage}` : stage;
}

function App() {
    const [overview, setOverview] = useState(null);
    const [jobs, setJobs] = useState([]);
    const [selected, setSelected] = useState(null);
    const [detailsLoading, setDetailsLoading] = useState(false);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [retryingJobId, setRetryingJobId] = useState(null);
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
            setSelected((old) => {
                if (!old) return null;
                const latest = history.jobs.find((job) => job.facebookUrl === old.facebookUrl);
                return latest ? { ...old, ...latest, attempts: old.attempts } : old;
            });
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

    async function retryFailedJob(job) {
        setRetryingJobId(job._id);
        setNotice("");
        try {
            const response = await fetch(`/api/jobs/${job._id}/retry`, {
                method: "POST",
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || "Could not retry this publish");
            setNotice("Retry started. Progress will appear in publishing history.");
            setSelected(null);
            await refresh(true);
        } catch (error) {
            setNotice(error.message);
        } finally {
            setRetryingJobId(null);
        }
    }

    async function openJob(job) {
        setSelected(job);
        setDetailsLoading(true);
        try {
            const response = await fetch(`/api/jobs/${job._id}`);
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || "Could not load attempt history");
            setSelected({ ...data.job, attempts: data.attempts || [] });
        } catch (error) {
            setNotice(error.message);
        } finally {
            setDetailsLoading(false);
        }
    }

    const windowTime = (name) => overview?.windows?.[name];

    return (
        <div className="min-h-screen bg-black text-white selection:bg-white selection:text-black">
            <main className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-[5.25vw] font-sans">
                {/* Header */}
                <header className="flex h-[78px] items-center justify-between border-b border-neutral-800">
                    <a
                        className="group flex items-center gap-3.5 text-base font-semibold tracking-tight text-white no-underline"
                        href="#"
                    >
                        <span className="grid size-9 place-items-center border border-white bg-white font-mono text-sm font-bold tracking-tighter text-black transition group-hover:bg-black group-hover:text-white">
                            RR
                        </span>
                        <span>
                            Facebook to Instagram
                            <small className="block font-mono text-[11px] font-normal uppercase tracking-[0.2em] text-neutral-400">
                                publishing console
                            </small>
                        </span>
                    </a>
                    <div className="flex items-center gap-4">
                        <span className="hidden items-center gap-2 border border-neutral-800 bg-neutral-950 px-3 py-1.5 font-mono text-xs text-neutral-300 sm:flex">
                            <i className="size-1.5 rounded-full bg-white animate-pulse" />
                            SCHEDULER ACTIVE
                        </span>
                        <button
                            className="grid size-9 place-items-center border border-neutral-800 bg-neutral-950 text-lg text-neutral-300 transition hover:border-white hover:bg-white hover:text-black active:scale-95"
                            onClick={() => refresh()}
                            aria-label="Refresh dashboard"
                            title="Refresh"
                        >
                            ↻
                        </button>
                    </div>
                </header>

                {/* Hero Banner */}
                <section className="relative my-8 flex min-h-64 flex-col justify-between gap-8 overflow-hidden border border-neutral-800 bg-[#080808] p-7 sm:flex-row sm:items-center sm:p-12">
                    {/* Subtle monochrome grid pattern */}
                    <div
                        className="pointer-events-none absolute inset-0 opacity-[0.07]"
                        style={{
                            backgroundImage:
                                "linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)",
                            backgroundSize: "32px 32px",
                        }}
                    />

                    <div className="relative z-10">
                        <p className="mb-3 font-mono text-xs font-medium uppercase tracking-[0.25em] text-neutral-400">
                            INSTAGRAM · REELS AUTOMATION
                        </p>
                        <h1 className="text-4xl font-semibold leading-[1.1] tracking-tight text-white sm:text-5xl">
                            Your publishing queue,
                            <br />
                            <span className="font-light text-neutral-400">
                                in strict rhythm.
                            </span>
                        </h1>
                        <p className="mt-4 max-w-md text-sm leading-relaxed text-neutral-400">
                            Two automated handoffs daily. Every reel tracked
                            from source ingestion to final publication.
                        </p>
                    </div>

                    <div className="relative z-10 flex flex-row-reverse items-center justify-end gap-4 sm:flex-col sm:items-end">
                        <span className="font-mono text-xs uppercase tracking-wider text-neutral-400">
                            ◷ Asia / Kolkata
                        </span>
                        <button
                            className="border border-white bg-white px-5 py-3 text-sm font-semibold tracking-tight text-black transition hover:bg-black hover:text-white disabled:cursor-not-allowed disabled:border-neutral-800 disabled:bg-neutral-900 disabled:text-neutral-600"
                            onClick={trigger}
                            disabled={busy || overview?.remainingLinks === 0}
                        >
                            {busy ? "STARTING…" : "↗ PUBLISH NEXT VIDEO"}
                        </button>
                    </div>
                </section>

                {/* Notice Alert */}
                {notice && (
                    <div
                        className="-mt-4 mb-8 flex items-center justify-between border border-white bg-neutral-950 px-4 py-3 text-sm text-white"
                        role="status"
                    >
                        <div className="flex items-center gap-3">
                            <span className="font-mono text-xs uppercase tracking-wider bg-white text-black px-1.5 py-0.5 font-bold">
                                INFO
                            </span>
                            <span>{notice}</span>
                        </div>
                        <button
                            className="px-2 text-lg text-neutral-400 hover:text-white"
                            onClick={() => setNotice("")}
                        >
                            ×
                        </button>
                    </div>
                )}

                {/* Publishing Windows */}
                <section className="mb-8">
                    <div className="mb-4 flex items-end justify-between gap-3">
                        <div>
                            <p className="mb-1.5 font-mono text-xs uppercase tracking-[0.2em] text-neutral-500">
                                SCHEDULE
                            </p>
                            <h2 className="text-xl font-semibold tracking-tight text-white">
                                Publishing windows
                            </h2>
                        </div>
                        <span className="text-right font-mono text-xs text-neutral-500">
                            POLLS EVERY 10M · IST
                        </span>
                    </div>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        {["morning", "evening"].map((slot) => (
                            <article
                                className="group flex h-24 items-center gap-4 border border-neutral-800 bg-[#080808] px-5 transition hover:border-neutral-500 hover:bg-neutral-950"
                                key={slot}
                            >
                                <div className="grid size-11 shrink-0 place-items-center border border-neutral-700 bg-black text-xl text-white transition group-hover:border-white group-hover:bg-white group-hover:text-black">
                                    {slot === "morning" ? "☼" : "☾"}
                                </div>
                                <div className="flex min-w-0 flex-col gap-0.5">
                                    <span className="font-mono text-[11px] uppercase tracking-widest text-neutral-400">
                                        {slot} edition
                                    </span>
                                    <strong className="font-mono text-sm font-semibold text-white">
                                        {windowTime(slot) ||
                                            "Window unavailable"}
                                    </strong>
                                    <small className="text-xs text-neutral-500">
                                        One randomized publish per day
                                    </small>
                                </div>
                                <span className="ml-auto font-mono text-sm text-neutral-600 transition group-hover:text-white">
                                    ↗
                                </span>
                            </article>
                        ))}
                    </div>
                </section>

                {/* KPI Metrics */}
                <section className="my-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
                    <article className="relative flex h-[126px] flex-col justify-between border border-neutral-800 bg-[#080808] p-5 transition hover:border-neutral-600">
                        <div>
                            <span className="font-mono text-[11px] uppercase tracking-wider text-neutral-400">
                                Links in queue
                            </span>
                            <strong className="mt-1.5 block font-mono text-3xl font-semibold tracking-tight text-white">
                                {overview?.remainingLinks ?? "—"}
                            </strong>
                        </div>
                        <small className="text-xs text-neutral-500">
                            waiting to be shared
                        </small>
                        <b className="absolute right-5 top-5 font-mono text-sm font-normal text-neutral-500">
                            ↗
                        </b>
                    </article>

                    <article className="relative flex h-[126px] flex-col justify-between border border-neutral-800 bg-[#080808] p-5 transition hover:border-neutral-600">
                        <div>
                            <span className="font-mono text-[11px] uppercase tracking-wider text-neutral-400">
                                Published
                            </span>
                            <strong className="mt-1.5 block font-mono text-3xl font-semibold tracking-tight text-white">
                                {overview?.totalPublished ?? "—"}
                            </strong>
                        </div>
                        <small className="text-xs text-neutral-500">
                            reels sent to Instagram
                        </small>
                        <b className="absolute right-5 top-5 font-mono text-sm font-normal text-white">
                            ✓
                        </b>
                    </article>

                    <article className="relative flex h-[126px] flex-col justify-between border border-neutral-800 bg-[#080808] p-5 transition hover:border-neutral-600">
                        <div>
                            <span className="font-mono text-[11px] uppercase tracking-wider text-neutral-400">
                                Needs attention
                            </span>
                            <strong className="mt-1.5 block font-mono text-3xl font-semibold tracking-tight text-white">
                                {overview?.totalFailed ?? "—"}
                            </strong>
                        </div>
                        <small className="text-xs text-neutral-500">
                            failed attempts to inspect
                        </small>
                        <b className="absolute right-5 top-5 font-mono text-sm font-normal text-neutral-400">
                            !
                        </b>
                    </article>

                    <article className="relative flex h-[126px] flex-col justify-between border border-neutral-800 bg-[#080808] p-5 transition hover:border-neutral-600">
                        <div>
                            <span className="font-mono text-[11px] uppercase tracking-wider text-neutral-400">
                                System status
                            </span>
                            <strong className="mt-1.5 block text-2xl font-semibold tracking-tight text-white">
                                {overview?.processingJob
                                    ? "Working"
                                    : "All clear"}
                            </strong>
                        </div>
                        <small className="truncate text-xs text-neutral-500">
                            {overview?.processingJob?.currentStage?.replaceAll(
                                "_",
                                " ",
                            ) || "No active publishing job"}
                        </small>
                        <b
                            className={`absolute right-5 top-5 size-2 rounded-full ${
                                overview?.processingJob
                                    ? "animate-ping bg-white"
                                    : "bg-neutral-600"
                            }`}
                        />
                    </article>
                </section>

                {/* Publishing History Table */}
                <section className="mb-12">
                    <div className="mb-4 flex items-end justify-between gap-3">
                        <div>
                            <p className="mb-1.5 font-mono text-xs uppercase tracking-[0.2em] text-neutral-500">
                                AUDIT LOG
                            </p>
                            <h2 className="text-xl font-semibold tracking-tight text-white">
                                Publishing history
                            </h2>
                        </div>
                        <span className="font-mono text-xs text-neutral-500">
                            {jobs.length} RECENT ATTEMPTS
                        </span>
                    </div>
                    <div className="overflow-auto border border-neutral-800 bg-[#080808]">
                        <table className="w-full min-w-[950px] border-collapse text-left">
                            <thead className="border-b border-neutral-800 bg-neutral-950 font-mono text-[11px] uppercase tracking-wider text-neutral-400">
                                <tr>
                                    <th className="whitespace-nowrap px-4 py-3.5 font-medium">
                                        Facebook source
                                    </th>
                                    <th className="whitespace-nowrap px-4 py-3.5 font-medium">
                                        Caption
                                    </th>
                                    <th className="whitespace-nowrap px-4 py-3.5 font-medium">
                                        Status
                                    </th>
                                    <th className="whitespace-nowrap px-4 py-3.5 font-medium">
                                        Stage
                                    </th>
                                    <th className="whitespace-nowrap px-4 py-3.5 font-medium">
                                        Scheduled
                                    </th>
                                    <th className="whitespace-nowrap px-4 py-3.5 font-medium">
                                        Published
                                    </th>
                                    <th className="whitespace-nowrap px-4 py-3.5 font-medium">
                                        Instagram ID
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-900">
                                {jobs.map((job) => (
                                    <tr
                                        key={job._id}
                                        onClick={() => void openJob(job)}
                                        className="cursor-pointer transition-colors hover:bg-neutral-900/80"
                                    >
                                        <td className="max-w-56 px-4 py-3.5 text-sm">
                                            <span className="block max-w-48 truncate font-medium text-white">
                                                {job.facebookUrl}
                                            </span>
                                            <small className="font-mono text-xs text-neutral-500">
                                                {job.attemptCount || 1} {(job.attemptCount || 1) === 1 ? "attempt" : "attempts"} · latest
                                            </small>
                                        </td>
                                        <td className="max-w-56 px-4 py-3.5 text-sm text-neutral-400">
                                            <span className="block max-w-36 truncate">
                                                {job.caption || "—"}
                                            </span>
                                        </td>
                                        <td className="max-w-56 px-4 py-3.5 text-sm">
                                            <Status value={job.status} />
                                        </td>
                                        <td className="max-w-56 px-4 py-3.5 text-sm text-neutral-300">
                                            <span className="block max-w-36 truncate capitalize">
                                                {stageLabel(job)}
                                            </span>
                                        </td>
                                        <td className="max-w-56 px-4 py-3.5 font-mono text-xs text-neutral-400">
                                            {dateTime(job.scheduledFor)}
                                        </td>
                                        <td className="max-w-56 px-4 py-3.5 font-mono text-xs text-neutral-400">
                                            {job.status === "published"
                                                ? dateTime(job.completedAt)
                                                : "—"}
                                        </td>
                                        <td className="max-w-56 px-4 py-3.5 font-mono text-xs text-neutral-300">
                                            {job.instagramMediaId || "—"}
                                        </td>
                                    </tr>
                                ))}
                                {!jobs.length && (
                                    <tr>
                                        <td
                                            colSpan="7"
                                            className="p-10 text-center font-mono text-xs uppercase tracking-wider text-neutral-500"
                                        >
                                            {loading
                                                ? "Gathering your publishing history…"
                                                : "No publishing attempts yet. Queue is ready."}
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>

                {/* Footer */}
                <footer className="flex flex-col justify-between gap-2 border-t border-neutral-900 py-6 font-mono text-xs text-neutral-500 sm:flex-row">
                    <span>
                        FACEBOOK TO INSTAGRAM AUTOMATION · LOCAL CONSOLE
                    </span>
                    <span>AUTO-REFRESH: 5S</span>
                </footer>

                {/* Slide-over Details Drawer */}
                {selected && (
                    <div
                        className="fixed inset-0 z-50 flex justify-end bg-black/80 backdrop-blur-xs"
                        onClick={() => setSelected(null)}
                    >
                        <article
                            className="h-full w-full max-w-[480px] overflow-auto border-l border-neutral-800 bg-[#050505] p-6 shadow-2xl sm:p-8"
                            onClick={(event) => event.stopPropagation()}
                        >
                            <div className="flex items-start justify-between border-b border-neutral-800 pb-5">
                                <div>
                                    <p className="mb-1.5 font-mono text-xs uppercase tracking-[0.2em] text-neutral-400">
                                        {selected.attemptCount || selected.attempts?.length || 1} ATTEMPTS
                                    </p>
                                    <h2 className="text-2xl font-semibold tracking-tight text-white">
                                        Job details
                                    </h2>
                                </div>
                                <button
                                    className="grid size-9 place-items-center border border-neutral-800 bg-black text-lg text-neutral-400 transition hover:border-white hover:bg-white hover:text-black"
                                    onClick={() => setSelected(null)}
                                    aria-label="Close"
                                >
                                    ×
                                </button>
                            </div>

                            {detailsLoading && (
                                <p className="py-4 font-mono text-xs uppercase tracking-wider text-neutral-500">Loading attempt history…</p>
                            )}
                            <div className="flex items-center gap-3 py-5 text-sm capitalize text-neutral-300">
                                <Status value={selected.status} />
                                <span className="font-mono text-xs text-neutral-400">
                                    {stageLabel(selected)}
                                </span>
                            </div>

                            <div className="divide-y divide-neutral-900 border-y border-neutral-900">
                                <Detail
                                    label="Facebook URL"
                                    value={selected.facebookUrl}
                                    link
                                />
                                <Detail
                                    label="Original caption"
                                    value={
                                        selected.caption || "No caption found"
                                    }
                                />
                                <Detail
                                    label="Original video"
                                    value={selected.originalVideoUrl || "—"}
                                    link
                                />
                                <Detail
                                    label="Scheduled for"
                                    value={dateTime(selected.scheduledFor)}
                                    mono
                                />
                                <Detail
                                    label="Started"
                                    value={dateTime(selected.startedAt)}
                                    mono
                                />
                                <Detail
                                    label="Completed"
                                    value={dateTime(selected.completedAt)}
                                    mono
                                />
                                <Detail
                                    label="Instagram ID"
                                    value={selected.instagramMediaId || "—"}
                                    mono
                                />
                            </div>

                            {selected.errorMessage && (
                                <div className="mt-6 border border-dashed border-neutral-500 bg-neutral-950 p-4 text-sm leading-relaxed">
                                    <strong className="font-mono text-xs uppercase tracking-wider text-white">
                                        ! Error Log
                                    </strong>
                                    <p className="mt-2 break-words font-mono text-xs text-neutral-300">
                                        {selected.errorMessage}
                                    </p>
                                </div>
                            )}
                            {selected.status === "failed" && (
                                <button
                                    className="mt-6 w-full border border-white bg-white px-4 py-3 font-mono text-sm font-semibold uppercase tracking-wider text-black transition hover:bg-black hover:text-white disabled:cursor-wait disabled:border-neutral-800 disabled:bg-neutral-900 disabled:text-neutral-500"
                                    onClick={() => retryFailedJob(selected)}
                                    disabled={retryingJobId === selected._id}
                                >
                                    {retryingJobId === selected._id ? "Starting retry…" : "↻ Retry publish"}
                                </button>
                            )}

                            <div className="mt-8 space-y-4">
                                <h3 className="font-mono text-xs uppercase tracking-[0.2em] text-neutral-400">Attempt history</h3>
                                {(selected.attempts || [selected]).map((attempt) => (
                                    <section key={attempt._id} className="border border-neutral-800 bg-neutral-950 p-4">
                                        <div className="mb-4 flex items-center justify-between gap-3 border-b border-neutral-800 pb-3">
                                            <span className="font-mono text-xs uppercase tracking-wider text-neutral-400">Attempt #{attempt.attempt}</span>
                                            <Status value={attempt.status} />
                                        </div>
                                        <div className="space-y-2 text-sm text-neutral-300">
                                            <p><span className="text-neutral-500">Stage:</span> {stageLabel(attempt)}</p>
                                            <p><span className="text-neutral-500">Caption:</span> {attempt.caption || "No caption found"}</p>
                                            <p><span className="text-neutral-500">Original video:</span> {attempt.originalVideoUrl ? <a className="break-all text-white underline" href={attempt.originalVideoUrl} target="_blank" rel="noreferrer">Open video</a> : "—"}</p>
                                            <p><span className="text-neutral-500">Scheduled:</span> {dateTime(attempt.scheduledFor)}</p>
                                            <p><span className="text-neutral-500">Started:</span> {dateTime(attempt.startedAt)}</p>
                                            <p><span className="text-neutral-500">Completed:</span> {dateTime(attempt.completedAt)}</p>
                                            <p><span className="text-neutral-500">Instagram ID:</span> {attempt.instagramMediaId || "—"}</p>
                                            {attempt.errorMessage && <p className="break-words border-t border-neutral-800 pt-3 font-mono text-xs text-neutral-400"><span className="text-white">Error:</span> {attempt.errorMessage}</p>}
                                        </div>
                                    </section>
                                ))}
                            </div>
                        </article>
                    </div>
                )}
            </main>
        </div>
    );
}

function Detail({ label, value, link = false, mono = false }) {
    return (
        <div className="grid grid-cols-[130px_1fr] gap-3 py-3.5 text-sm leading-relaxed">
            <label className="font-mono text-xs uppercase tracking-wider text-neutral-500">
                {label}
            </label>
            <div
                className={`break-all text-neutral-200 ${
                    mono ? "font-mono text-xs" : ""
                }`}
            >
                {link && value !== "—" && value ? (
                    <a
                        className="text-white underline decoration-neutral-600 underline-offset-4 transition hover:decoration-white"
                        href={value}
                        target="_blank"
                        rel="noreferrer"
                    >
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
