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
        <span
            className={`inline-flex items-center gap-2 whitespace-nowrap text-sm capitalize ${{ green: "text-[#94c49a]", red: "text-[#e09888]", blue: "text-[#9eafe0]", gray: "text-[#98a098]" }[color]}`}
        >
            <i className="size-1.5 rounded-full bg-current" />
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

    const windowTime = (name) => overview?.windows?.[name];

    return (
        <main className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-[5.25vw] font-sans text-[#e7eae3]">
            <header className="flex h-[78px] items-center justify-between border-b border-[#2c332d]">
                <a
                    className="flex items-center gap-3 text-base font-semibold tracking-tight text-[#e7eae3] no-underline"
                    href="#"
                >
                    <span className="grid size-9 place-items-center rounded-[10px] border border-[#415347] bg-[#26342a] text-base font-bold tracking-tight text-[#c1dcc0]">
                        rr
                    </span>
                    <span>
                        Facebook to Instagram Automation
                        <small className="block text-sm font-medium uppercase tracking-widest text-[#89938a]">
                            publishing console
                        </small>
                    </span>
                </a>
                <div className="flex items-center gap-4">
                    <span className="flex items-center gap-2 text-sm text-[#9aa69b]">
                        <i className="size-1.5 rounded-full bg-current" />{" "}
                        Scheduler active
                    </span>
                    <button
                        className="size-9 rounded-lg border border-[#2c332d] bg-[#1d221e] text-xl text-[#c0c9bf] transition hover:-translate-y-px hover:border-[#455248] hover:bg-[#29312a]"
                        onClick={() => refresh()}
                        aria-label="Refresh dashboard"
                        title="Refresh"
                    >
                        ↻
                    </button>
                </div>
            </header>

            <section className="relative my-8 flex min-h-64 flex-col justify-between gap-6 overflow-hidden border border-[#364239] bg-[#1c251e] p-7 sm:flex-row sm:items-center sm:p-12">
                <div>
                    <p className="mb-3 text-sm font-bold tracking-[.19em] text-[#91a294]">
                        INSTAGRAM · REELS
                    </p>
                    <h1 className="z-10 text-4xl font-semibold leading-tight tracking-tight text-[#edf0e9] sm:text-5xl">
                        Your publishing queue,
                        <br />
                        <em className="font-normal not-italic text-[#a7bba8]">
                            in good rhythm.
                        </em>
                    </h1>
                    <p className="mt-4 max-w-md text-sm leading-relaxed text-[#a0aaa0]">
                        Two quiet handoffs a day. Every post, tracked from
                        source to published.
                    </p>
                </div>
                <div className="z-10 flex flex-row-reverse items-center justify-end gap-4 sm:flex-col sm:items-end">
                    <span className="text-sm text-[#9aa69b]">
                        ◷ &nbsp;Asia / Kolkata
                    </span>
                    <button
                        className="rounded border border-[#a6c1a5] bg-[#b6d0b6] px-4 py-3 text-sm font-semibold text-[#172019] shadow-lg transition hover:-translate-y-0.5 hover:bg-[#c8dfc7] disabled:cursor-not-allowed disabled:opacity-50"
                        onClick={trigger}
                        disabled={busy || overview?.remainingLinks === 0}
                    >
                        {busy ? "Starting…" : "↗  Publish next video"}
                    </button>
                </div>
                <div className="pointer-events-none absolute -top-48 right-40 size-[370px] rounded-full border border-[#93af9622]" />
                <div className="pointer-events-none absolute -top-36 right-52 size-[280px] rounded-full border border-[#93af9622]" />
                <span className="pointer-events-none absolute right-[34%] top-1/2 text-4xl text-[#a9c1aa] opacity-70">
                    ✳
                </span>
            </section>

            {notice && (
                <div
                    className="-mt-6 mb-7 flex items-center justify-between border border-[#3a5140] bg-[#1b281e] px-4 py-3 text-sm text-[#bbd0bc]"
                    role="status"
                >
                    <span>{notice}</span>
                    <button className="text-lg" onClick={() => setNotice("")}>
                        ×
                    </button>
                </div>
            )}

            <section className="mb-6">
                <div className="mb-4 flex items-end justify-between gap-3">
                    <div>
                        <p className="mb-3 text-sm font-bold tracking-[.19em] text-[#91a294]">
                            ON THE CALENDAR
                        </p>
                        <h2 className="text-2xl font-semibold tracking-tight text-[#e2e6df]">
                            Publishing windows
                        </h2>
                    </div>
                    <span className="max-w-48 text-right text-sm text-[#89938a]">
                        Checks every 10 minutes · Asia/Kolkata
                    </span>
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {["morning", "evening"].map((slot) => (
                        <article
                            className="flex h-24 items-center gap-4 border border-[#2c332d] bg-[#181c19] px-5 transition hover:-translate-y-0.5 hover:border-[#3a453b] hover:bg-[#1d221e]"
                            key={slot}
                        >
                            <div
                                className={`grid size-11 shrink-0 place-items-center rounded-full border text-2xl ${slot === "morning" ? "border-[#514b37] bg-[#2d2b21] text-[#d0bc7e]" : "border-[#3c4253] bg-[#242833] text-[#aab4da]"}`}
                            >
                                {slot === "morning" ? "☼" : "☾"}
                            </div>
                            <div className="flex min-w-0 flex-col gap-1">
                                <span className="text-sm capitalize tracking-wide text-[#89938a]">
                                    {slot} edition
                                </span>
                                <strong className="text-sm font-semibold text-[#dfe4dc]">
                                    {windowTime(slot) || "Window unavailable"}
                                </strong>
                                <small className="text-sm text-[#808b82]">
                                    One randomized publish per day
                                </small>
                            </div>
                            <span className="ml-auto text-base text-[#859187]">
                                ↗
                            </span>
                        </article>
                    ))}
                </div>
            </section>

            <section className="my-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
                <article className="relative flex h-[122px] flex-col justify-between border border-[#2c332d] bg-[#181c19] p-4">
                    <div>
                        <span className="text-xs font-medium uppercase tracking-wide text-[#a0aaa1]">
                            Links in queue
                        </span>
                        <strong className="mt-1 block text-2xl font-semibold tracking-tight text-[#dfe4dc]">
                            {overview?.remainingLinks ?? "—"}
                        </strong>
                    </div>
                    <small className="text-xs text-[#808b82]">
                        waiting to be shared
                    </small>
                    <b className="absolute right-4 top-4 text-base text-[#8e9a8e]">
                        ↗
                    </b>
                </article>

                <article className="relative flex h-[122px] flex-col justify-between border border-[#2c332d] bg-[#181c19] p-4">
                    <div>
                        <span className="text-xs font-medium uppercase tracking-wide text-[#a0aaa1]">
                            Published
                        </span>
                        <strong className="mt-1 block text-2xl font-semibold tracking-tight text-[#dfe4dc]">
                            {overview?.totalPublished ?? "—"}
                        </strong>
                    </div>
                    <small className="text-xs text-[#808b82]">
                        reels sent to Instagram
                    </small>
                    <b className="absolute right-4 top-4 text-base text-[#8fbd94]">
                        ✳
                    </b>
                </article>

                <article className="relative flex h-[122px] flex-col justify-between border border-[#2c332d] bg-[#181c19] p-4">
                    <div>
                        <span className="text-xs font-medium uppercase tracking-wide text-[#a0aaa1]">
                            Needs a look
                        </span>
                        <strong className="mt-1 block text-2xl font-semibold tracking-tight text-[#dfe4dc]">
                            {overview?.totalFailed ?? "—"}
                        </strong>
                    </div>
                    <small className="text-xs text-[#808b82]">
                        failed attempts to inspect
                    </small>
                    <b className="absolute right-4 top-4 text-base text-[#d49385]">
                        !
                    </b>
                </article>

                <article className="relative flex h-[122px] flex-col justify-between border border-[#2c332d] bg-[#181c19] p-4">
                    <div>
                        <span className="text-xs font-medium uppercase tracking-wide text-[#a0aaa1]">
                            In progress
                        </span>
                        <strong className="mt-1 block text-2xl font-semibold tracking-tight text-[#dfe4dc]">
                            {overview?.processingJob ? "Working" : "All clear"}
                        </strong>
                    </div>
                    <small className="text-xs text-[#808b82]">
                        {overview?.processingJob?.currentStage?.replaceAll(
                            "_",
                            " ",
                        ) || "No active publishing job"}
                    </small>
                    <b className="absolute right-5 top-5 size-2 rounded-full bg-[#8fba92] shadow-[0_0_0_4px_#8fba921b]" />
                </article>
            </section>

            <section className="mb-12">
                <div className="mb-4 flex items-end justify-between gap-3">
                    <div>
                        <p className="mb-3 text-sm font-bold tracking-[.19em] text-[#91a294]">
                            THE PAPER TRAIL
                        </p>
                        <h2 className="text-2xl font-semibold tracking-tight text-[#e2e6df]">
                            Publishing history
                        </h2>
                    </div>
                    <span className="max-w-48 text-right text-sm text-[#89938a]">
                        {jobs.length} recent attempts
                    </span>
                </div>
                <div className="overflow-auto border border-[#2c332d] bg-[#181c19]">
                    <table className="w-full min-w-[950px] border-collapse text-left">
                        <thead className="bg-[#202520] text-sm uppercase tracking-wider text-[#98a298]">
                            <tr>
                                <th className="whitespace-nowrap px-4 py-3 text-left font-semibold">
                                    Facebook source
                                </th>
                                <th className="whitespace-nowrap px-4 py-3 text-left font-semibold">
                                    Caption
                                </th>
                                <th className="whitespace-nowrap px-4 py-3 text-left font-semibold">
                                    Status
                                </th>
                                <th className="whitespace-nowrap px-4 py-3 text-left font-semibold">
                                    Stage
                                </th>
                                <th className="whitespace-nowrap px-4 py-3 text-left font-semibold">
                                    Scheduled
                                </th>
                                <th className="whitespace-nowrap px-4 py-3 text-left font-semibold">
                                    Published
                                </th>
                                <th className="whitespace-nowrap px-4 py-3 text-left font-semibold">
                                    Instagram ID
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {jobs.map((job) => (
                                <tr
                                    key={job._id}
                                    onClick={() => setSelected(job)}
                                    className="cursor-pointer transition-colors hover:bg-[#202720]"
                                >
                                    <td className="max-w-56 border-t border-[#252b26] px-4 py-3 text-sm text-[#aab2aa]">
                                        <span className="block max-w-48 truncate text-[#b1cfb2]">
                                            {job.facebookUrl}
                                        </span>
                                        <small className="text-sm text-[#808b82]">
                                            Attempt {job.attempt}
                                        </small>
                                    </td>
                                    <td className="max-w-56 border-t border-[#252b26] px-4 py-3 text-sm text-[#aab2aa]">
                                        <span className="block max-w-36 truncate">
                                            {job.caption || "—"}
                                        </span>
                                    </td>
                                    <td className="max-w-56 border-t border-[#252b26] px-4 py-3 text-sm text-[#aab2aa]">
                                        <Status value={job.status} />
                                    </td>
                                    <td className="max-w-56 border-t border-[#252b26] px-4 py-3 text-sm text-[#aab2aa]">
                                        <span className="block max-w-36 truncate capitalize">
                                            {job.currentStage?.replaceAll(
                                                "_",
                                                " ",
                                            )}
                                        </span>
                                    </td>
                                    <td className="max-w-56 border-t border-[#252b26] px-4 py-3 text-sm text-[#aab2aa]">
                                        {dateTime(job.scheduledFor)}
                                    </td>
                                    <td className="max-w-56 border-t border-[#252b26] px-4 py-3 text-sm text-[#aab2aa]">
                                        {job.status === "published"
                                            ? dateTime(job.completedAt)
                                            : "—"}
                                    </td>
                                    <td className="max-w-56 border-t border-[#252b26] px-4 py-3 text-sm text-[#aab2aa]">
                                        {job.instagramMediaId || "—"}
                                    </td>
                                </tr>
                            ))}
                            {!jobs.length && (
                                <tr>
                                    <td
                                        colSpan="7"
                                        className="p-8 text-center text-sm text-[#8c978e]"
                                    >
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
            <footer className="flex justify-between gap-3 pb-7 text-sm text-[#7c877e]">
                <span>
                    Facebook to Instagram Automation <i>·</i> local publishing
                    console
                </span>
                <span>Updates every 5 seconds</span>
            </footer>

            {selected && (
                <div
                    className="fixed inset-0 z-10 flex justify-end bg-black/80"
                    onClick={() => setSelected(null)}
                >
                    <article
                        className="h-full w-full max-w-[470px] overflow-auto border-l border-[#353d36] bg-[#171b18] p-6 shadow-2xl sm:p-8"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="flex items-start justify-between border-b border-[#2c332d] pb-5">
                            <div>
                                <p className="mb-3 text-sm font-bold tracking-[.19em] text-[#91a294]">
                                    ATTEMPT {selected.attempt}
                                </p>
                                <h2 className="text-2xl font-semibold">
                                    Job details
                                </h2>
                            </div>
                            <button
                                className="size-9 rounded-lg border border-[#2c332d] bg-[#1d221e] text-xl text-[#c0c9bf] transition hover:-translate-y-px hover:border-[#455248] hover:bg-[#29312a]"
                                onClick={() => setSelected(null)}
                                aria-label="Close"
                            >
                                ×
                            </button>
                        </div>
                        <div className="flex items-center gap-3 py-4 text-sm capitalize text-[#a0aaa1]">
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
                            <div className="mt-5 border border-[#613f39] bg-[#2c201e] p-4 text-sm leading-relaxed text-[#e6a294]">
                                <strong className="text-sm font-semibold text-[#dfe4dc]">
                                    What needs attention
                                </strong>
                                <p className="mt-2 break-words text-[#d5aaa2]">
                                    {selected.errorMessage}
                                </p>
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
        <div className="grid grid-cols-[125px_1fr] gap-3 border-t border-[#252b26] py-3 text-sm leading-relaxed">
            <label className="text-[#929d93]">{label}</label>
            <div>
                {link && value !== "—" && value ? (
                    <a
                        className="text-[#b6d0b6] underline underline-offset-4"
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
