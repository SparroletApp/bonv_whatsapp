"use client";

import { useEffect, useState } from "react";
import "../custom-message/custome-message.css";
import "./trigger.css";
import botService, { BotFlowResponse } from "@/app/apiservice/botservice";
import triggerService, {
    KeywordTrigger,
    KeywordTriggerPayload,
    MatchType,
} from "@/app/apiservice/triggerservice";
import { apiError } from "@/app/utils/apiError";

const MATCH_LABELS: Record<MatchType, string> = {
    CONTAINS: "Contains word / phrase",
    EXACT: "Exact message",
    STARTS_WITH: "Starts with",
};

const EMPTY_FORM: KeywordTriggerPayload = {
    keyword: "",
    matchType: "CONTAINS",
    botFlowId: 0,
    priority: 0,
    active: true,
};

export default function KeywordTriggerPage() {
    const [triggers, setTriggers] = useState<KeywordTrigger[]>([]);
    const [flows, setFlows] = useState<BotFlowResponse[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [info, setInfo] = useState("");

    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState<KeywordTrigger | null>(null);
    const [form, setForm] = useState<KeywordTriggerPayload>(EMPTY_FORM);

    const [currentPage, setCurrentPage] = useState(1);
    const [rowsPerPage, setRowsPerPage] = useState(10);

    const totalPages = Math.max(1, Math.ceil(triggers.length / rowsPerPage));
    const paginated = triggers.slice(
        (currentPage - 1) * rowsPerPage,
        currentPage * rowsPerPage
    );
    const startRow = triggers.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1;
    const endRow = Math.min(currentPage * rowsPerPage, triggers.length);

    const load = async () => {
        const [t, f] = await Promise.all([
            triggerService.list(),
            botService.list(),
        ]);
        setTriggers(t);
        setFlows(f);
    };

    useEffect(() => {
        (async () => {
            try {
                setLoading(true);
                setError("");
                await load();
            } catch (e) {
                setError(apiError(e));
            } finally {
                setLoading(false);
            }
        })();
    }, []);

    const openNew = () => {
        setEditing(null);
        setForm({ ...EMPTY_FORM, botFlowId: flows[0]?.id ?? 0 });
        setError("");
        setInfo("");
        setShowForm(true);
    };

    const openEdit = (t: KeywordTrigger) => {
        setEditing(t);
        setForm({
            keyword: t.keyword,
            matchType: t.matchType,
            botFlowId: t.botFlowId,
            priority: t.priority,
            active: t.active,
        });
        setError("");
        setInfo("");
        setShowForm(true);
    };

    const closeForm = () => {
        setShowForm(false);
        setEditing(null);
    };

    const save = async () => {
        if (!form.keyword.trim()) {
            setError("Enter a keyword.");
            return;
        }
        if (!form.botFlowId) {
            setError("Select a bot flow to run.");
            return;
        }

        setSaving(true);
        setError("");

        try {
            const payload = { ...form, keyword: form.keyword.trim() };

            if (editing) {
                await triggerService.update(editing.id, payload);
            } else {
                await triggerService.create(payload);
            }

            await load();
            setInfo(`Keyword “${payload.keyword}” saved.`);
            closeForm();
        } catch (e) {
            setError(apiError(e));
        } finally {
            setSaving(false);
        }
    };

    const toggle = async (t: KeywordTrigger) => {
        try {
            await triggerService.setActive(t.id, !t.active);
            await load();
        } catch (e) {
            setError(apiError(e));
        }
    };

    const remove = async (t: KeywordTrigger) => {
        if (!confirm(`Delete keyword “${t.keyword}”?`)) return;

        try {
            await triggerService.remove(t.id);
            await load();
            setInfo("Keyword deleted.");
        } catch (e) {
            setError(apiError(e));
        }
    };

    return (
        <div className="bb-page">
            <div className="bb-head">
                <div>
                    <h1>Keyword triggers</h1>
                    <p>
                        Start a bot automatically when a customer sends a message
                        containing a keyword. No template needed.
                    </p>
                </div>

                <button
                    className="bb-btn bb-btn-primary"
                    onClick={openNew}
                    disabled={flows.length === 0}
                >
                    + New keyword
                </button>
            </div>

            {error && <div className="bb-alert">{error}</div>}
            {info && <div className="bb-info">{info}</div>}

            {!loading && flows.length === 0 && (
                <div className="bb-alert">
                    Create a bot flow in the Bot builder first, then link keywords to it.
                </div>
            )}

            {showForm && (
                <div className="kt-form">
                    <h3>{editing ? "Edit keyword" : "New keyword"}</h3>

                    <div className="kt-grid">
                        <label>
                            <span>Keyword</span>
                            <input
                                maxLength={100}
                                placeholder="e.g. japan, all packages, price"
                                value={form.keyword}
                                onChange={(e) =>
                                    setForm({ ...form, keyword: e.target.value })
                                }
                            />
                        </label>

                        <label>
                            <span>Match type</span>
                            <select
                                value={form.matchType}
                                onChange={(e) =>
                                    setForm({
                                        ...form,
                                        matchType: e.target.value as MatchType,
                                    })
                                }
                            >
                                {(Object.keys(MATCH_LABELS) as MatchType[]).map((m) => (
                                    <option key={m} value={m}>
                                        {MATCH_LABELS[m]}
                                    </option>
                                ))}
                            </select>
                        </label>

                        <label>
                            <span>Bot to run</span>
                            <select
                                value={form.botFlowId}
                                onChange={(e) =>
                                    setForm({
                                        ...form,
                                        botFlowId: Number(e.target.value),
                                    })
                                }
                            >
                                <option value={0}>Select a bot…</option>
                                {flows.map((f) => (
                                    <option key={f.id} value={f.id}>
                                        {f.name}
                                        {f.active ? "" : " (paused)"}
                                    </option>
                                ))}
                            </select>
                        </label>

                        <label>
                            <span>Priority</span>
                            <input
                                type="number"
                                value={form.priority}
                                onChange={(e) =>
                                    setForm({
                                        ...form,
                                        priority: Number(e.target.value) || 0,
                                    })
                                }
                            />
                            <small>Higher wins when several keywords match one message.</small>
                        </label>
                    </div>

                    <label className="bb-switch kt-active">
                        <input
                            type="checkbox"
                            checked={form.active}
                            onChange={(e) =>
                                setForm({ ...form, active: e.target.checked })
                            }
                        />
                        <span>{form.active ? "Active" : "Paused"}</span>
                    </label>

                    <div className="kt-form-actions">
                        <button className="bb-btn bb-btn-ghost" onClick={closeForm}>
                            Cancel
                        </button>
                        <button
                            className="bb-btn bb-btn-primary"
                            onClick={save}
                            disabled={saving}
                        >
                            {saving ? "Saving…" : "Save keyword"}
                        </button>
                    </div>
                </div>
            )}

            {loading ? (
                <p>Loading…</p>
            ) : triggers.length === 0 ? (
                <div className="bb-empty">
                    <h3>No keywords yet</h3>
                    <p>
                        Add a keyword like “japan” and choose the bot that should
                        reply when a customer mentions it.
                    </p>
                </div>
            ) : (
                <>
                    <div className="bb-pagination-top">
                        <div className="bb-rows-select">
                            <label htmlFor="kt-rows">Rows per page:</label>
                            <select
                                id="kt-rows"
                                value={rowsPerPage}
                                onChange={(e) => {
                                    setRowsPerPage(Number(e.target.value));
                                    setCurrentPage(1);
                                }}
                            >
                                <option value={5}>5</option>
                                <option value={10}>10</option>
                                <option value={25}>25</option>
                                <option value={50}>50</option>
                            </select>
                        </div>

                        <span>
                            Showing {startRow}–{endRow} of {triggers.length} keywords
                        </span>
                    </div>

                    <table className="bb-table">
                        <thead>
                            <tr>
                                <th>Keyword</th>
                                <th>Match</th>
                                <th>Bot</th>
                                <th>Priority</th>
                                <th>Status</th>
                                <th />
                            </tr>
                        </thead>

                        <tbody>
                            {paginated.map((t) => (
                                <tr key={t.id}>
                                    <td><strong>{t.keyword}</strong></td>
                                    <td>{MATCH_LABELS[t.matchType]}</td>
                                    <td>
                                        {t.botFlowName}
                                        {!t.botFlowActive && (
                                            <span className="kt-warn"> · bot paused</span>
                                        )}
                                    </td>
                                    <td>{t.priority}</td>
                                    <td>
                                        <label className="bb-switch">
                                            <input
                                                type="checkbox"
                                                checked={t.active}
                                                onChange={() => toggle(t)}
                                            />
                                            <span>{t.active ? "Active" : "Paused"}</span>
                                        </label>
                                    </td>
                                    <td className="bb-actions">
                                        <button
                                            className="bb-btn bb-btn-ghost"
                                            onClick={() => openEdit(t)}
                                        >
                                            Edit
                                        </button>
                                        <button
                                            className="bb-btn bb-btn-danger"
                                            onClick={() => remove(t)}
                                        >
                                            Delete
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    <div className="bb-pagination-bottom">
                        <span>
                            Page {currentPage} of {totalPages}
                        </span>

                        <div className="bb-pagination-buttons">
                            <button
                                className="bb-btn bb-btn-ghost"
                                disabled={currentPage === 1}
                                onClick={() => setCurrentPage((p) => p - 1)}
                            >
                                Previous
                            </button>
                            <button
                                className="bb-btn bb-btn-ghost"
                                disabled={currentPage >= totalPages}
                                onClick={() => setCurrentPage((p) => p + 1)}
                            >
                                Next
                            </button>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}