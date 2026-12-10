
"use client";

import "./campaign.css";
import campaignService, {
    CampaignMessage,
    CampaignResponse,
} from "@/app/apiservice/campaignservice";
import { apiError } from "@/app/utils/apiError";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import TourLogin from "../component/tourloginmodal";
import TourList, { Tour } from "../component/tourlist";
import FormSubmissionList from "../component/FormSubmissionList";
import tourConnectService from "@/app/apiservice/tourconnectservice";
import Swal from "sweetalert2";
import companyService from "../apiservice/companyservice";
import WhatsAppModal from "../WhatsappModal/page";

const STATUSES = ["ALL", "RUNNING", "COMPLETED", "FAILED"];
const MSG_FILTERS = ["ALL", "PENDING", "SENT", "DELIVERED", "READ", "FAILED"];

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

const fmt = (d: string | null) =>
    d
        ? new Date(d).toLocaleString(undefined, {
              day: "numeric",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
          })
        : "-";

export default function CampaignsPage() {
    const [items, setItems] = useState<CampaignResponse[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [q, setQ] = useState("");
    const [status, setStatus] = useState("ALL");
    const [selectedId, setSelectedId] = useState<number | null>(null);
    const [msgs, setMsgs] = useState<CampaignMessage[]>([]);
    const [msgFilter, setMsgFilter] = useState("ALL");
    const [resuming, setResuming] = useState(false);

    // Pagination states
    const [currentPage, setCurrentPage] = useState(1);
    const [rowsPerPage, setRowsPerPage] = useState(10);

    const [whatsappConnected, setWhatsappConnected] = useState(false);
    const [checkingWhatsApp, setCheckingWhatsApp] = useState(true);
    const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);

    const getCompanyId = (): number | null => {
        const storedCompanyId = sessionStorage.getItem("companyId");

        if (!storedCompanyId) return null;

        const id = Number(storedCompanyId);

        return Number.isInteger(id) && id > 0 ? id : null;
    };

    const checkWhatsAppConnection = async (): Promise<boolean> => {
        const companyId = getCompanyId();

        if (!companyId) {
            setWhatsappConnected(false);
            setCheckingWhatsApp(false);
            setError("Company ID not found. Please login again.");
            return false;
        }

        setCheckingWhatsApp(true);

        try {
            const company = await companyService.getCompanyById({
                id: companyId,
            });

            const connected = Boolean(
                company?.whatsappBusinessAccountId &&
                company?.whatsappPhoneNumberId
            );

            setWhatsappConnected(connected);

            return connected;
        } catch (e) {
            setWhatsappConnected(false);
            setError(apiError(e));
            return false;
        } finally {
            setCheckingWhatsApp(false);
        }
    };

    useEffect(() => {
        void checkWhatsAppConnection();
    }, []);

    const loadList = async () => {
        try {
            const companyId = getCompanyId();

            if (!companyId) {
                setItems([]);
                setError("Company ID not found. Please login again.");
                return;
            }

            const response = await campaignService.getByCompanyId(companyId);

            setItems(response);
            setError("");
        } catch (e) {
            setError(apiError(e));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadList();

        const interval = setInterval(loadList, 5000);

        return () => clearInterval(interval);
    }, []);

    const handleWhatsAppConnected = async () => {
        setShowWhatsAppModal(false);
        setError("");

        try {
            const companyId = getCompanyId();

            if (!companyId) {
                setError("Company ID not found. Please login again.");
                return;
            }

            const company = await companyService.getCompanyById({
                id: companyId,
            });

            const connected = Boolean(
                company?.whatsappBusinessAccountId &&
                company?.whatsappPhoneNumberId
            );

            setWhatsappConnected(connected);

            if (connected) {
                await loadList();

                await Swal.fire({
                    title: "WhatsApp Connected!",
                    text: "Your WhatsApp account is connected successfully.",
                    icon: "success",
                    confirmButtonColor: "#064e45",
                });
            }
        } catch (e) {
            setError(apiError(e));
        }
    };

    useEffect(() => {
        if (selectedId == null) return;

        const loadMessages = () => {
            campaignService
                .messages(selectedId)
                .then(setMsgs)
                .catch(() => {});
        };

        loadMessages();

        const interval = setInterval(loadMessages, 4000);

        return () => clearInterval(interval);
    }, [selectedId]);

    const selected =
        items.find((c) => c.id === selectedId) || null;

    const open = (c: CampaignResponse) => {
        setSelectedId(c.id);
        setMsgs([]);
        setMsgFilter("ALL");
    };

    const close = () => setSelectedId(null);

    const resume = async () => {
        if (!selected) return;

        setResuming(true);

        try {
            await campaignService.resume(selected.id);
            await loadList();

            const updatedMessages = await campaignService.messages(
                selected.id
            );

            setMsgs(updatedMessages);
        } catch (e) {
            setError(apiError(e));
        } finally {
            setResuming(false);
        }
    };

    const stats = useMemo(() => {
        const sum = (fn: (c: CampaignResponse) => number) =>
            items.reduce(
                (total, c) => total + (fn(c) || 0),
                0
            );

        return {
            campaigns: items.length,
            contacts: sum((c) => c.total),
            sent: sum((c) => c.sent),
            unread: sum((c) => c.sent - c.read),
            read: sum((c) => c.read),
            replies: sum((c) => c.replied),
            failed: sum((c) => c.failed),
            pending: sum((c) => c.pending),
        };
    }, [items]);

    const cards = [
        {
            label: "Total campaigns",
            value: stats.campaigns,
            hint: `${stats.contacts} contacts targeted`,
            tone: "blue",
        },
        {
            label: "Messages sent",
            value: stats.sent,
            hint: `${stats.pending} still pending`,
            tone: "green",
        },
        {
            label: "Unread",
            value: stats.unread,
            hint: "Sent, not opened yet",
            tone: "amber",
        },
        {
            label: "Read",
            value: stats.read,
            hint: "Opened by contacts",
            tone: "green",
        },
        {
            label: "Responses",
            value: stats.replies,
            hint: "Replies received",
            tone: "purple",
        },
        {
            label: "Failed",
            value: stats.failed,
            hint: "Not delivered",
            tone: "red",
        },
    ];

    // Search and status filtering
    const shown = useMemo(() => {
        const search = q.trim().toLowerCase();

        return [...items]
            .sort((a, b) => b.id - a.id)
            .filter(
                (c) =>
                    (status === "ALL" || c.status === status) &&
                    (!search ||
                        c.name.toLowerCase().includes(search) ||
                        (c.templateName || "")
                            .toLowerCase()
                            .includes(search))
            );
    }, [items, q, status]);

    // ==============================
    // FRONTEND PAGINATION
    // ==============================

    const totalPages = Math.ceil(shown.length / rowsPerPage);

    const paginatedItems = useMemo(() => {
        const startIndex = (currentPage - 1) * rowsPerPage;

        return shown.slice(startIndex, startIndex + rowsPerPage);
    }, [shown, currentPage, rowsPerPage]);

    const startRow =
        shown.length === 0
            ? 0
            : (currentPage - 1) * rowsPerPage + 1;

    const endRow = Math.min(
        currentPage * rowsPerPage,
        shown.length
    );

    // Display a maximum of 5 page buttons at a time
    const pageNumbers = useMemo(() => {
        const maxVisiblePages = 5;

        let startPage = Math.max(
            1,
            currentPage - Math.floor(maxVisiblePages / 2)
        );

        let endPage = Math.min(
            totalPages,
            startPage + maxVisiblePages - 1
        );

        if (endPage - startPage + 1 < maxVisiblePages) {
            startPage = Math.max(
                1,
                endPage - maxVisiblePages + 1
            );
        }

        return Array.from(
            { length: Math.max(0, endPage - startPage + 1) },
            (_, i) => startPage + i
        );
    }, [currentPage, totalPages]);

    // Reset page when filters or page size change
    useEffect(() => {
        setCurrentPage(1);
    }, [q, status, rowsPerPage]);

    // Keep page valid when campaigns are refreshed or removed
    useEffect(() => {
        if (totalPages === 0) {
            if (currentPage !== 1) setCurrentPage(1);
        } else if (currentPage > totalPages) {
            setCurrentPage(totalPages);
        }
    }, [currentPage, totalPages]);

    const shownMsgs =
        msgFilter === "ALL"
            ? msgs
            : msgs.filter((m) => m.status === msgFilter);

    const pct = (c: CampaignResponse) =>
        c.total
            ? Math.round(
                  ((c.total - c.pending) / c.total) * 100
              )
            : 0;

    if (checkingWhatsApp) {
        return (
            <div className="cmp-page">
                <div className="cmp-whatsapp-loading">
                    <span className="cmp-whatsapp-spinner"></span>
                    <p>Checking your WhatsApp connection...</p>
                </div>
            </div>
        );
    }

    if (!whatsappConnected) {
        return (
            <div className="cmp-page">
                <div className="cmp-whatsapp-connect">
                    <div className="cmp-whatsapp-icon">
                        <i className="bi bi-whatsapp"></i>
                    </div>

                    <h2>Connect your WhatsApp</h2>

                    <p>
                        Your WhatsApp Business Account is not connected.
                        Connect your account to create and manage campaigns,
                        send messages and communicate with your customers.
                    </p>

                    <div className="cmp-whatsapp-features">
                        <div>
                            <i className="bi bi-check-circle-fill"></i>
                            Create and manage WhatsApp campaigns
                        </div>

                        <div>
                            <i className="bi bi-check-circle-fill"></i>
                            Send bulk WhatsApp messages
                        </div>

                        <div>
                            <i className="bi bi-check-circle-fill"></i>
                            Track sent, delivered and read messages
                        </div>

                        <div>
                            <i className="bi bi-check-circle-fill"></i>
                            Manage customer responses
                        </div>
                    </div>

                    {error && (
                        <div className="cmp-alert">
                            {error}
                        </div>
                    )}

                    <button
                        type="button"
                        className="cmp-whatsapp-connect-btn"
                        onClick={() => setShowWhatsAppModal(true)}
                    >
                        <i className="bi bi-whatsapp"></i>
                        Connect WhatsApp
                    </button>

                    <small>
                        Securely connect your WhatsApp Business Account through Meta.
                    </small>
                </div>

                {showWhatsAppModal && (
                    <WhatsAppModal
                        onClose={() => setShowWhatsAppModal(false)}
                        onConnected={handleWhatsAppConnected}
                    />
                )}
            </div>
        );
    }

    return (
        <>
            <div className="cmp-page">
                <div className="cmp-top">
                    <h1 style={{ margin: 0 }}>Campaigns</h1>

                    <div className="cmp-top-actions">
                        <Link href="/campaign/create" className="cmp-btn">
                            + Create campaign
                        </Link>
                    </div>
                </div>

                {error && (
                    <div className="cmp-alert">
                        {error}
                    </div>
                )}

                <div className="cmp-cards">
                    {cards.map((card) => (
                        <div
                            className={`cmp-card cmp-tone-${card.tone}`}
                            key={card.label}
                        >
                            <span className="cmp-card-label">
                                {card.label}
                            </span>

                            <b>{card.value}</b>

                            <small>{card.hint}</small>
                        </div>
                    ))}
                </div>

                <div className="cmp-list-head">
                    <input
                        className="cmp-search"
                        placeholder="Search campaign or template…"
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                    />

                    <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value)}
                    >
                        {STATUSES.map((s) => (
                            <option key={s} value={s}>
                                {s}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="cmp-table-wrap">
                    <table className="cmp-table">
                        <thead>
                            <tr>
                                <th>Campaign</th>
                                <th>Template</th>
                                <th>Status</th>
                                <th>Progress</th>
                                <th>Total</th>
                                <th>Sent</th>
                                <th>Unread</th>
                                <th>Read</th>
                                <th>Replies</th>
                                <th>Failed</th>
                                <th>Launch time</th>
                            </tr>
                        </thead>

                        <tbody>
                            {loading && (
                                <tr>
                                    <td colSpan={11} className="cmp-empty">
                                        Loading…
                                    </td>
                                </tr>
                            )}

                            {!loading && shown.length === 0 && (
                                <tr>
                                    <td colSpan={11} className="cmp-empty">
                                        No campaigns yet.{" "}
                                        <Link href="/campaign/create">
                                            Create your first campaign
                                        </Link>
                                    </td>
                                </tr>
                            )}

                            {!loading &&
                                paginatedItems.map((c) => (
                                    <tr
                                        key={c.id}
                                        className={`cmp-row ${
                                            selectedId === c.id ? "on" : ""
                                        }`}
                                        onClick={() => open(c)}
                                    >
                                        <td>
                                            <strong>{c.name}</strong>
                                        </td>

                                        <td className="cmp-mono">
                                            {c.templateName}
                                        </td>

                                        <td>
                                            <span
                                                className={`cmp-badge cmp-${c.status.toLowerCase()}`}
                                            >
                                                {c.status}
                                            </span>
                                        </td>

                                        <td>
                                            <div className="cmp-mini">
                                                <div
                                                    style={{
                                                        width: `${pct(c)}%`,
                                                    }}
                                                />
                                            </div>
                                            <small>{pct(c)}%</small>
                                        </td>

                                        <td>{c.total}</td>
                                        <td>{c.sent}</td>
                                        <td>{c.sent - c.read}</td>
                                        <td>{c.read}</td>
                                        <td>{c.replied}</td>

                                        <td className={c.failed ? "cmp-err" : ""}>
                                            {c.failed}
                                        </td>

                                        <td className="cmp-mono">
                                            {fmt(c.createdAt)}
                                        </td>
                                    </tr>
                                ))}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                {!loading && shown.length > 0 && (
                    <div className="cmp-pagination">
                        <div className="cmp-pagination-info">
                            Showing <strong>{startRow}-{endRow}</strong> of{" "}
                            <strong>{shown.length}</strong> campaigns
                        </div>

                        <div className="cmp-pagination-controls">
                            <select
                                className="cmp-page-size"
                                value={rowsPerPage}
                                onChange={(e) =>
                                    setRowsPerPage(Number(e.target.value))
                                }
                            >
                                {PAGE_SIZE_OPTIONS.map((size) => (
                                    <option key={size} value={size}>
                                        {size} rows
                                    </option>
                                ))}
                            </select>

                            <button
                                type="button"
                                className="cmp-page-btn"
                                disabled={currentPage === 1}
                                onClick={() =>
                                    setCurrentPage((p) => Math.max(1, p - 1))
                                }
                                aria-label="Previous page"
                            >
                                <i className="bi bi-chevron-left"></i>
                            </button>

                            {pageNumbers.map((page) => (
                                <button
                                    type="button"
                                    key={page}
                                    className={`cmp-page-btn ${
                                        currentPage === page ? "active" : ""
                                    }`}
                                    onClick={() => setCurrentPage(page)}
                                >
                                    {page}
                                </button>
                            ))}

                            <button
                                type="button"
                                className="cmp-page-btn"
                                disabled={currentPage >= totalPages}
                                onClick={() =>
                                    setCurrentPage((p) =>
                                        Math.min(totalPages, p + 1)
                                    )
                                }
                                aria-label="Next page"
                            >
                                <i className="bi bi-chevron-right"></i>
                            </button>
                        </div>
                    </div>
                )}

                {selected && (
                    <>
                        <div
                            className="cmp-overlay"
                            onClick={close}
                        />

                        <aside className="cmp-drawer">
                            <header className="cmp-drawer-head">
                                <div>
                                    <h2>{selected.name}</h2>

                                    <span
                                        className={`cmp-badge cmp-${selected.status.toLowerCase()}`}
                                    >
                                        {selected.status}
                                    </span>

                                    <p className="cmp-sub">
                                        Template:{" "}
                                        <strong>{selected.templateName}</strong>
                                        {" · "}
                                        Created {fmt(selected.createdAt)}
                                    </p>

                                    <p className="cmp-sub">
                                        Launch time:{" "}
                                        <strong>{fmt(selected.createdAt)}</strong>
                                    </p>
                                </div>

                                <button
                                    className="cmp-close"
                                    onClick={close}
                                    aria-label="Close"
                                >
                                    ✕
                                </button>
                            </header>

                            <div className="cmp-drawer-body">
                                <div className="cmp-progress">
                                    <div
                                        style={{
                                            width: `${pct(selected)}%`,
                                        }}
                                    />
                                </div>

                                <p className="cmp-sub">
                                    {pct(selected)}% processed ·{" "}
                                    {selected.pending} pending

                                    {selected.pending > 0 &&
                                        selected.status !== "RUNNING" &&
                                        selected.status !== "COMPLETED" && (
                                            <button
                                                className="cmp-link"
                                                disabled={resuming}
                                                onClick={resume}
                                            >
                                                {resuming
                                                    ? "Resuming…"
                                                    : "Resume sending"}
                                            </button>
                                        )}
                                </p>

                                <div className="cmp-mini-cards">
                                    <div>
                                        <b>{selected.total}</b>
                                        <span>Total</span>
                                    </div>

                                    <div>
                                        <b>{selected.sent}</b>
                                        <span>Sent</span>
                                    </div>

                                    <div>
                                        <b>{selected.sent - selected.read}</b>
                                        <span>Unread</span>
                                    </div>

                                    <div>
                                        <b>{selected.read}</b>
                                        <span>Read</span>
                                    </div>

                                    <div>
                                        <b>{selected.replied}</b>
                                        <span>Replies</span>
                                    </div>

                                    <div>
                                        <b>{selected.failed}</b>
                                        <span>Failed</span>
                                    </div>
                                </div>

                                <div className="cmp-list-head">
                                    <h3>Recipients</h3>

                                    <select
                                        value={msgFilter}
                                        onChange={(e) =>
                                            setMsgFilter(e.target.value)
                                        }
                                    >
                                        {MSG_FILTERS.map((s) => (
                                            <option key={s} value={s}>
                                                {s}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="cmp-table-wrap">
                                    <table className="cmp-table">
                                        <thead>
                                            <tr>
                                                <th>Name</th>
                                                <th>Phone</th>
                                                <th>Status</th>
                                                <th>Sent</th>
                                                <th>Error</th>
                                            </tr>
                                        </thead>

                                        <tbody>
                                            {shownMsgs.length === 0 && (
                                                <tr>
                                                    <td
                                                        colSpan={5}
                                                        className="cmp-empty"
                                                    >
                                                        No messages
                                                    </td>
                                                </tr>
                                            )}

                                            {shownMsgs.map((m) => (
                                                <tr key={m.id}>
                                                    <td>{m.recipientName}</td>
                                                    <td>{m.recipientPhone}</td>

                                                    <td>
                                                        <span
                                                            className={`cmp-badge cmp-${m.status.toLowerCase()}`}
                                                        >
                                                            {m.status}
                                                        </span>
                                                    </td>

                                                    <td>
                                                        {m.sentAt
                                                            ? new Date(
                                                                  m.sentAt
                                                              ).toLocaleTimeString()
                                                            : "-"}
                                                    </td>

                                                    <td className="cmp-err">
                                                        {m.errorMessage || "-"}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </aside>
                    </>
                )}
            </div>
        </>
    );
}
