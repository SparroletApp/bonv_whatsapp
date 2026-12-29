"use client";

import { useEffect, useState } from "react";

import callLogService, { CallLog as Call } from "../apiservice/calllogservice";
import inboxService from "../apiservice/inboxservice";
import { apiError } from "../utils/apiError";
import "./calllog.css";

const FILTERS = ["All", "Incoming", "Outgoing", "Missed"] as const;

const STATUS: Record<Call["status"], string> = {
    RINGING: "Ringing",
    CALLING: "Calling",
    ANSWERED: "On call",
    COMPLETED: "Completed",
    MISSED: "Missed",
    NO_ANSWER: "No answer",
    REJECTED: "Rejected",
};

const lastTen = (phone: string) => String(phone ?? "").replace(/\D/g, "").slice(-10);

const list = (response: any): any[] => {
    while (response && !Array.isArray(response) && response.data !== undefined) response = response.data;
    return Array.isArray(response) ? response : [];
};

// Server times have no zone, so they are read as UTC (same as the inbox)
const toTime = (value: string) => new Date(/Z$|[+-]\d{2}:\d{2}$/.test(value) ? value : `${value}Z`).getTime();

const formatDate = (value: string) =>
    new Date(toTime(value)).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric", month: "short", year: "numeric",
        hour: "2-digit", minute: "2-digit", hour12: true,
    });

const duration = (call: Call) => {
    if (!call.answeredAt || !call.endedAt) return "-";
    const s = Math.max(0, Math.round((toTime(call.endedAt) - toTime(call.answeredAt)) / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export default function CallLogPage() {
    const [calls, setCalls] = useState<Call[]>([]);
    const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            try {
                const [history, chats] = await Promise.all([
                    callLogService.history(),
                    inboxService.conversations(),
                ]);
                if (cancelled) return;

                const names = new Map(list(chats).map((c) => [lastTen(c.phone), c.name]));
                setCalls(list(history).map((c: Call) => ({ ...c, name: names.get(lastTen(c.phone)) || c.name || c.phone })));
                setError("");
            } catch (e) {
                if (!cancelled) setError(apiError(e));
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        load();
        const timer = setInterval(load, 5000);

        return () => {
            cancelled = true;
            clearInterval(timer);
        };
    }, []);

    const query = search.trim().toLowerCase();

    const visible = calls.filter((c) => {
        if (filter === "Incoming" && c.direction !== "INBOUND") return false;
        if (filter === "Outgoing" && c.direction !== "OUTBOUND") return false;
        if (filter === "Missed" && c.status !== "MISSED") return false;
        return `${c.name} ${c.phone}`.toLowerCase().includes(query);
    });

    return (
        <div className="cl-page">
            <div className="cl-header">
                <h2><i className="bi bi-telephone" /> Call History</h2>
                <input
                    className="cl-search"
                    placeholder="Search name or number"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                />
            </div>

            <div className="cl-filters">
                {FILTERS.map((f) => (
                    <button key={f} type="button" className={filter === f ? "cl-active" : ""} onClick={() => setFilter(f)}>
                        {f}
                    </button>
                ))}
            </div>

            {error && <div className="cl-error">{error}</div>}

            <div className="cl-table-wrap">
                <table className="cl-table">
                    <thead>
                        <tr>
                            <th>Contact</th><th>Type</th><th>Status</th><th>Handled by</th><th>Date</th><th>Duration</th>
                        </tr>
                    </thead>
                    <tbody>
                        {visible.map((c) => (
                            <tr key={c.id}>
                                <td>
                                    <strong>{c.name}</strong>
                                    <span>+{c.phone}</span>
                                </td>
                                <td>
                                    <i className={`bi ${c.direction === "INBOUND" ? "bi-telephone-inbound" : "bi-telephone-outbound"}`} />{" "}
                                    {c.direction === "INBOUND" ? "Incoming" : "Outgoing"}
                                </td>
                                <td>
                                    <span className={`cl-status cl-${c.status.toLowerCase()}`}>{STATUS[c.status]}</span>
                                </td>
                                <td>{c.staffName || "-"}</td>
                                <td>{formatDate(c.startedAt)}</td>
                                <td>{duration(c)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>

                {visible.length === 0 && (
                    <div className="cl-empty">{loading ? "Loading calls..." : "No calls found"}</div>
                )}
            </div>
        </div>
    );
}