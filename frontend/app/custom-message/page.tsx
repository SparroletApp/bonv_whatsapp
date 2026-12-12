"use client";

import { useEffect, useState } from "react";
import "./custome-message.css";
import templateService, { TemplateResponse } from "@/app/apiservice/templateservice";
import botService, { BotFlowResponse, BotFlowLimit } from "@/app/apiservice/botservice";
import { apiError } from "@/app/utils/apiError";
import FlowCanvas, { FlowInitial } from "./canvas";

type View = "list" | "edit";

const quickReplyCount = (t: TemplateResponse): number => {
    try {
        const all: { type: string }[] = t.buttonsJson ? JSON.parse(t.buttonsJson) : [];
        return all.filter((b) => b.type === "QUICK_REPLY").length;
    } catch {
        return 0;
    }
};

const limitMessage = (info: BotFlowLimit | null): string => {
    if (!info) return "";
    if (info.limit <= 0 && !info.unlimited) {
        return "You need an active plan to create bot flows.";
    }
    return (
        `Your ${info.planName} plan allows only ${info.limit} bot flow${info.limit === 1 ? "" : "s"}. ` +
        `You have used ${info.used}. Delete a flow or upgrade your plan to add more.`
    );
};

export default function BotBuilderPage() {
    const [view, setView] = useState<View>("list");
    const [flows, setFlows] = useState<BotFlowResponse[]>([]);
    const [templates, setTemplates] = useState<TemplateResponse[]>([]);
    const [limitInfo, setLimitInfo] = useState<BotFlowLimit | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [info, setInfo] = useState("");
    const [template, setTemplate] = useState<TemplateResponse | null>(null);
    const [flow, setFlow] = useState<BotFlowResponse | null>(null);
    const [editorKey, setEditorKey] = useState(0);
    const [saving, setSaving] = useState(false);
    const [currentPage, setCurrentPage] = useState(1);
    const [rowsPerPage, setRowsPerPage] = useState(10);

    const totalPages = Math.max(1, Math.ceil(flows.length / rowsPerPage));

    const paginatedFlows = flows.slice(
        (currentPage - 1) * rowsPerPage,
        currentPage * rowsPerPage
    );

    const startRow = flows.length === 0
        ? 0
        : (currentPage - 1) * rowsPerPage + 1;

    const endRow = Math.min(currentPage * rowsPerPage, flows.length);

    const loadFlows = async () => {
        const companyId = sessionStorage.getItem("companyId");

        if (!companyId) {
            throw new Error("Company ID not found. Please connect your company.");
        }

        const [response, limit] = await Promise.all([
            botService.list(),
            botService.limit(),
        ]);

        setFlows(response);
        setLimitInfo(limit);
    };

    useEffect(() => {
        (async () => {
            try {
                setLoading(true);
                setError("");

                await Promise.all([
                    loadFlows(),
                    templateService.list().then(setTemplates),
                ]);
            } catch (e) {
                setError(apiError(e));
            } finally {
                setLoading(false);
            }
        })();
    }, []);

    const eligible = templates.filter((t) => quickReplyCount(t) > 0);
    const limitReached = limitInfo?.reached ?? false;

    const startCreate = () => {
        if (limitReached) return;
        setError("");
        setInfo("");
        setTemplate(null);
        setFlow(null);
        setEditorKey((k) => k + 1);
        setView("edit");
    };

    const edit = (f: BotFlowResponse) => {
        setError("");
        setInfo("");

        if (f.templateId == null) {
            setTemplate(null);
        } else {
            const t = templates.find((x) => x.id === f.templateId);

            if (!t) {
                setError("The template for this bot no longer exists in your account.");
                return;
            }

            setTemplate(t);
        }

        setFlow(f);
        setEditorKey((k) => k + 1);
        setView("edit");
    };

    const save = async (
        name: string,
        active: boolean,
        graphJson: string,
        templateId: TemplateResponse["id"] | null
    ) => {
        setSaving(true);
        setError("");

        try {
            const saved = flow
                ? await botService.update(flow.id, { name, templateId, graphJson, active })
                : await botService.create({ name, templateId, graphJson, active });

            setFlow(saved);
            await loadFlows();
            setInfo(`Bot “${saved.name}” saved.`);
        } catch (e) {
            setError(apiError(e));
        } finally {
            setSaving(false);
        }
    };

    const toggle = async (f: BotFlowResponse) => {
        try {
            await botService.setActive(f.id, !f.active);
            await loadFlows();
        } catch (e) {
            setError(apiError(e));
        }
    };

    const remove = async (f: BotFlowResponse) => {
        if (!confirm(`Delete bot “${f.name}”?`)) return;

        try {
            await botService.remove(f.id);
            await loadFlows();
            setInfo("Bot deleted.");
        } catch (e) {
            setError(apiError(e));
        }
    };

    if (view === "edit") {
        const initial: FlowInitial = {
            name: flow?.name ?? (template ? `${template.name} bot` : "New bot"),
            active: flow?.active ?? true,
            graphJson: flow?.graphJson ?? null,
        };

        return (
            <div className="bb-page">
                <FlowCanvas
                    key={editorKey}
                    template={template}
                    templates={eligible}
                    initial={initial}
                    saving={saving}
                    error={error}
                    onSave={save}
                    onBack={() => {
                        setView("list");
                        setError("");
                    }}
                />
                {info && <div className="bb-info">{info}</div>}
            </div>
        );
    }

    return (
        <div className="bb-page">
            <div className="bb-head">
                <div>
                    <h1>Bot builder</h1>
                    <p>
                        Reply automatically when customers tap a template button,
                        or when they send a keyword.
                    </p>
                </div>

                <span className="bb-tip-wrap">
                    <button
                        className="bb-btn bb-btn-primary"
                        onClick={startCreate}
                        disabled={limitReached}
                        aria-disabled={limitReached}
                    >
                        + Create bot
                    </button>

                    {limitReached && (
                        <span className="bb-tip" role="tooltip">
                            {limitMessage(limitInfo)}
                        </span>
                    )}
                </span>
            </div>

            {error && <div className="bb-alert">{error}</div>}
            {info && <div className="bb-info">{info}</div>}

            {loading ? (
                <p>Loading…</p>
            ) : flows.length === 0 ? (
                <div className="bb-empty">
                    <h3>No bots yet</h3>
                    <p>
                        Create a bot that replies when a customer taps a template
                        button, or sends a keyword like “japan” or “price”.
                    </p>
                </div>
            ) : (
                <>
                    <div className="bb-pagination-top">
                        <div className="bb-rows-select">
                            <label htmlFor="bb-rows">Rows per page:</label>
                            <select
                                id="bb-rows"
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
                            Showing {startRow}–{endRow} of {flows.length} bots
                        </span>
                    </div>

                    <table className="bb-table">
                        <thead>
                            <tr>
                                <th>Bot</th>
                                <th>Starts from</th>
                                <th>Status</th>
                                <th>Updated</th>
                                <th />
                            </tr>
                        </thead>

                        <tbody>
                            {paginatedFlows.map((f) => (
                                <tr key={f.id}>
                                    <td><strong>{f.name}</strong></td>
                                    <td>{f.templateName ?? "Keyword"}</td>
                                    <td>
                                        <label className="bb-switch">
                                            <input
                                                type="checkbox"
                                                checked={f.active}
                                                onChange={() => toggle(f)}
                                            />
                                            <span>{f.active ? "Active" : "Paused"}</span>
                                        </label>
                                    </td>
                                    <td>{new Date(f.updatedAt).toLocaleString()}</td>
                                    <td className="bb-actions">
                                        <button
                                            className="bb-btn bb-btn-ghost"
                                            onClick={() => edit(f)}
                                        >
                                            Edit
                                        </button>

                                        <button
                                            className="bb-btn bb-btn-danger"
                                            onClick={() => remove(f)}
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