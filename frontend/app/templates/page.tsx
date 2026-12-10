
"use client";

import "./template.css";

import { useCallback, useEffect, useMemo, useState } from "react";

import templateService, {
    TemplateResponse,
} from "@/app/apiservice/templateservice";

import companyService from "@/app/apiservice/companyservice";

import Modal from "@/app/component/Modal";
import TemplatePreview from "@/app/component/TemplatePreview";
import TemplateForm from "@/app/templatepage/form/page";

import { apiError } from "@/app/utils/apiError";
import WhatsAppModal from "../WhatsappModal/page";

const STATUSES = [
    "ALL",
    "APPROVED",
    "PENDING",
    "REJECTED",
    "PAUSED",
] as const;

type StatusFilter = (typeof STATUSES)[number];

const LANG: Record<string, string> = {
    en: "English",
    en_US: "English (US)",
    en_GB: "English (UK)",
    hi: "Hindi",
    ml: "Malayalam",
    ta: "Tamil",
};

const fmtDate = (d: string) =>
    d
        ? new Date(d).toLocaleDateString(undefined, {
              day: "numeric",
              month: "short",
              year: "numeric",
          })
        : "—";

export default function Template() {
    const [items, setItems] = useState<TemplateResponse[]>([]);

    const [currentPage, setCurrentPage] = useState(1);
    const [rowsPerPage, setRowsPerPage] = useState(10);

    const [loading, setLoading] = useState(true);
    const [checkingConnection, setCheckingConnection] = useState(true);
    const [syncing, setSyncing] = useState(false);

    const [error, setError] = useState("");
    const [info, setInfo] = useState("");

    const [q, setQ] = useState("");
    const [status, setStatus] = useState<StatusFilter>("ALL");
    const [category, setCategory] = useState("ALL");

    const [selected, setSelected] = useState<TemplateResponse | null>(null);
    const [showForm, setShowForm] = useState(false);

    const [whatsappConnected, setWhatsappConnected] = useState(false);
    const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
    const load = useCallback(async () => {
        const result = await templateService.list();
        setItems(result);
    }, []);

    const checkWhatsAppConnection = useCallback(async () => {
        const companyId = Number(sessionStorage.getItem("companyId"));

        if (!companyId || !Number.isFinite(companyId) || companyId <= 0) {
            throw new Error("Company ID not found. Please login again.");
        }

        const company = await companyService.getCompanyById({
            id: companyId,
        });

        const connected = Boolean(
            company?.whatsappBusinessAccountId &&
            company?.whatsappPhoneNumberId
        );

        setWhatsappConnected(connected);

        return connected;
    }, []);

    const syncNow = useCallback(
        async (silent = false) => {
            setSyncing(true);
            setError("");

            try {
                await templateService.sync();
                await load();

                if (!silent) {
                    setInfo("Templates refreshed from Meta.");
                }
            } catch (e) {
                setError("Could not refresh from Meta: " + apiError(e));
            } finally {
                setSyncing(false);
            }
        },
        [load]
    );

    useEffect(() => {
        let active = true;

        const initialize = async () => {
            try {
                const connected = await checkWhatsAppConnection();

                if (!active) return;

                if (connected) {
                    await load();

                    if (!active) return;

                    await syncNow(true);
                }
            } catch (e) {
                if (active) {
                    setError(apiError(e));
                }
            } finally {
                if (active) {
                    setCheckingConnection(false);
                    setLoading(false);
                }
            }
        };

        initialize();

        return () => {
            active = false;
        };
    }, [checkWhatsAppConnection, load, syncNow]);

    const handleWhatsAppConnected = useCallback(async () => {
        setShowWhatsAppModal(false);
        setError("");
        setInfo("");

        try {
            const connected = await checkWhatsAppConnection();

            if (connected) {
                await load();
                await syncNow(true);

                setInfo(
                    "WhatsApp connected successfully. Your templates are ready."
                );
            }
        } catch (e) {
            setError(apiError(e));
        }
    }, [checkWhatsAppConnection, load, syncNow]);

    const handleCloseWhatsAppModal = useCallback(() => {
        setShowWhatsAppModal(false);
    }, []);

    const counts = useMemo(() => {
        const c: Record<string, number> = {
            ALL: items.length,
        };

        items.forEach((t) => {
            c[t.status] = (c[t.status] || 0) + 1;
        });

        return c;
    }, [items]);

    const filtered = useMemo(() => {
        const s = q.trim().toLowerCase();

        return items.filter(
            (t) =>
                (status === "ALL" || t.status === status) &&
                (category === "ALL" || t.category === category) &&
                (!s ||
                    t.name.toLowerCase().includes(s) ||
                    t.body.toLowerCase().includes(s))
        );
    }, [items, q, status, category]);

    const totalPages = Math.ceil(filtered.length / rowsPerPage);

    const safeCurrentPage = Math.min(
        Math.max(currentPage, 1),
        Math.max(totalPages, 1)
    );

    const paginatedItems = useMemo(() => {
        const startIndex = (safeCurrentPage - 1) * rowsPerPage;

        return filtered.slice(startIndex, startIndex + rowsPerPage);
    }, [filtered, safeCurrentPage, rowsPerPage]);

    const startItem =
        filtered.length === 0
            ? 0
            : (safeCurrentPage - 1) * rowsPerPage + 1;

    const endItem = Math.min(
        safeCurrentPage * rowsPerPage,
        filtered.length
    );

    useEffect(() => {
        setCurrentPage(1);
    }, [q, status, category, rowsPerPage]);

    if (checkingConnection || loading) {
        return (
            <div className="tpl-page">
                <div className="tpl-loading">
                    <span className="tpl-loading-spinner"></span>
                    <p>Checking your WhatsApp connection...</p>
                </div>
            </div>
        );
    }

    if (!whatsappConnected) {
        return (
            <div className="tpl-page">
                <div className="tpl-connect-container">
                    <div className="tpl-connect-icon">
                        <i className="bi bi-whatsapp"></i>
                    </div>

                    <h1>Connect your WhatsApp</h1>

                    <p className="tpl-connect-description">
                        Your WhatsApp Business Account is not connected
                        yet. Connect your account to create, manage and
                        send WhatsApp message templates.
                    </p>

                    <div className="tpl-connect-features">
                        <div>
                            <i className="bi bi-check-circle-fill"></i>
                            Create WhatsApp message templates
                        </div>

                        <div>
                            <i className="bi bi-check-circle-fill"></i>
                            Manage approved and pending templates
                        </div>

                        <div>
                            <i className="bi bi-check-circle-fill"></i>
                            Create marketing and utility messages
                        </div>

                        <div>
                            <i className="bi bi-check-circle-fill"></i>
                            Sync templates directly from Meta
                        </div>
                    </div>

                    {error && (
                        <div className="tpl-alert tpl-alert-error">
                            {error}
                        </div>
                    )}

                    <button
                        type="button"
                        className="tpl-connect-btn"
                        onClick={() => setShowWhatsAppModal(true)}
                    >
                        <i className="bi bi-whatsapp"></i>
                        Connect WhatsApp
                    </button>

                    <p className="tpl-connect-footer">
                        Securely connect your WhatsApp Business Account
                        through Meta.
                    </p>
                </div>

                {showWhatsAppModal && (
                    <WhatsAppModal
                        onClose={handleCloseWhatsAppModal}
                        onConnected={handleWhatsAppConnected}
                    />
                )}
            </div>
        );
    }

    return (
        <div className="tpl-page">
            <div className="tpl-head">
                <div>
                    <h1>Message templates</h1>

                    <p>
                        {items.length} template
                        {items.length === 1 ? "" : "s"} in your WhatsApp account
                    </p>
                </div>

                <div className="tpl-actions">
                    <button
                        className="tpl-btn tpl-btn-ghost"
                        disabled={syncing}
                        onClick={() => syncNow()}
                    >
                        {syncing ? "Refreshing…" : "↻ Refresh from Meta"}
                    </button>

                    <button
                        className="tpl-btn tpl-btn-primary"
                        onClick={() => setShowForm(true)}
                    >
                        + Create template
                    </button>
                </div>
            </div>

            {error && (
                <div className="tpl-alert tpl-alert-error">
                    {error}
                </div>
            )}

            {info && (
                <div className="tpl-alert tpl-alert-info">
                    {info}
                </div>
            )}

            <div className="tpl-toolbar">
                <input
                    className="tpl-search"
                    placeholder="Search by name or message…"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                />

                <select
                    className="tpl-select"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                >
                    <option value="ALL">All categories</option>
                    <option value="MARKETING">Marketing</option>
                    <option value="UTILITY">Utility</option>
                </select>
            </div>

            <div className="tpl-tabs">
                {STATUSES.map((s) => (
                    <button
                        key={s}
                        className={`tpl-tab ${status === s ? "on" : ""}`}
                        onClick={() => setStatus(s)}
                    >
                        {s === "ALL"
                            ? "All"
                            : s[0] + s.slice(1).toLowerCase()}

                        <span>{counts[s] || 0}</span>
                    </button>
                ))}
            </div>

            {filtered.length === 0 ? (
                <div className="tpl-empty">
                    <div className="tpl-empty-icon">💬</div>

                    <h3>No templates found</h3>

                    <p>
                        {items.length === 0
                            ? "Create a template or refresh from Meta to load the ones in your account."
                            : "Try a different search or filter."}
                    </p>
                </div>
            ) : (
                <>
                    <div className="tpl-grid">
                        {paginatedItems.map((t) => (
                            <article
                                key={t.id}
                                className="tpl-card"
                                onClick={() => setSelected(t)}
                            >
                                <div className="tpl-card-top">
                                    <h3 className="tpl-name">
                                        {t.name}
                                    </h3>

                                    <span
                                        className={`tpl-badge tpl-s-${t.status.toLowerCase()}`}
                                    >
                                        {t.status}
                                    </span>
                                </div>

                                <div className="tpl-meta">
                                    <span className="tpl-chip">
                                        {t.category}
                                    </span>

                                    <span className="tpl-chip">
                                        {LANG[t.language] || t.language}
                                    </span>
                                </div>

                                <p className="tpl-body-snippet">
                                    {t.body}
                                </p>

                                <div className="tpl-card-foot">
                                    <span>
                                        {t.variableCount} variable
                                        {t.variableCount === 1 ? "" : "s"}
                                    </span>

                                    <span>{fmtDate(t.createdAt)}</span>
                                </div>
                            </article>
                        ))}
                    </div>

                    {/* Pagination */}
                    <div className="tpl-pagination">
                        <div className="tpl-pagination-left">
                            <span>Rows per page:</span>

                            <select
                                value={rowsPerPage}
                                onChange={(e) => {
                                    setRowsPerPage(Number(e.target.value));
                                    setCurrentPage(1);
                                }}
                                className="tpl-rows-select"
                            >
                                <option value={10}>10</option>
                                <option value={25}>25</option>
                                <option value={50}>50</option>
                                <option value={100}>100</option>
                            </select>

                            <span className="tpl-pagination-info">
                                {startItem}-{endItem} of {filtered.length}
                            </span>
                        </div>

                        <div className="tpl-pagination-right">
                            <button
                                className="tpl-page-btn"
                                disabled={safeCurrentPage === 1}
                                onClick={() => setCurrentPage(1)}
                                aria-label="First page"
                            >
                                «
                            </button>

                            <button
                                className="tpl-page-btn"
                                disabled={safeCurrentPage === 1}
                                onClick={() =>
                                    setCurrentPage((p) => Math.max(1, p - 1))
                                }
                                aria-label="Previous page"
                            >
                                ‹
                            </button>

                            <span className="tpl-page-number">
                                Page {safeCurrentPage} of {totalPages}
                            </span>

                            <button
                                className="tpl-page-btn"
                                disabled={safeCurrentPage >= totalPages}
                                onClick={() =>
                                    setCurrentPage((p) =>
                                        Math.min(totalPages, p + 1)
                                    )
                                }
                                aria-label="Next page"
                            >
                                ›
                            </button>

                            <button
                                className="tpl-page-btn"
                                disabled={safeCurrentPage >= totalPages}
                                onClick={() => setCurrentPage(totalPages)}
                                aria-label="Last page"
                            >
                                »
                            </button>
                        </div>
                    </div>
                </>
            )}

            {/* Template details drawer */}
            {selected && (
                <>
                    <div
                        className="tpl-overlay"
                        onClick={() => setSelected(null)}
                    />

                    <aside className="tpl-drawer">
                        <header className="tpl-drawer-head">
                            <div>
                                <h2>{selected.name}</h2>

                                <span
                                    className={`tpl-badge tpl-s-${selected.status.toLowerCase()}`}
                                >
                                    {selected.status}
                                </span>
                            </div>

                            <button
                                className="tpl-close"
                                onClick={() => setSelected(null)}
                                aria-label="Close"
                            >
                                ✕
                            </button>
                        </header>

                        <div className="tpl-drawer-body">
                            {selected.rejectionReason && (
                                <div className="tpl-alert tpl-alert-error">
                                    <strong>Rejected:</strong>{" "}
                                    {selected.rejectionReason}
                                </div>
                            )}

                            <h4 className="tpl-section">Preview</h4>

                            <div className="tpl-preview-wrap">
                                <TemplatePreview
                                    headerType={selected.headerType}
                                    headerText={selected.headerText}
                                    headerMediaUrl={selected.headerMediaUrl}
                                    body={selected.body}
                                    footerText={selected.footerText}
                                    values={[]}
                                    buttonsJson={selected.buttonsJson}
                                />
                            </div>
                        </div>
                    </aside>
                </>
            )}

            {/* Create template modal */}
            {showForm && (
                <Modal
                    title="Create template"
                    onClose={() => setShowForm(false)}
                >
                    <TemplateForm
                        onCreated={(t) => {
                            setShowForm(false);

                            setInfo(
                                `Template "${t.name}" submitted (status: ${t.status}). Meta usually reviews it within minutes.`
                            );

                            load();
                        }}
                    />
                </Modal>
            )}
        </div>
    );
}
