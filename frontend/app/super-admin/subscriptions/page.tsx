"use client";

import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import "./subscription.css";
import subscriptionService, {
    type SubscriptionResponseDto,
} from "@/app/apiservice/subscriptionservice";
import { getErrorMessage } from "@/app/component/errorMessage";
import { formatDate, formatPrice } from "@/app/component/formatters";
import ChangePlanModal from "../plans/changeplan/page";


function SubscriptionsContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const companyParam = searchParams?.get("companyId") ?? "";

    const [companyInput, setCompanyInput] = useState(companyParam);
    const [subs, setSubs] = useState<SubscriptionResponseDto[]>([]);
    const [active, setActive] = useState<SubscriptionResponseDto | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [busyId, setBusyId] = useState<number | null>(null);
    const [showChange, setShowChange] = useState(false);

    const companyId = Number(companyParam);
    const hasCompany = companyParam !== "" && Number.isInteger(companyId) && companyId > 0;

    // Queued plan (downgrade / renew). Taken from the list, so no extra API call.
    const upcoming = subs.find((s) => s.status === "UPCOMING") ?? null;

    const load = useCallback(async (id: number) => {
        setLoading(true);
        setError("");
        try {
            const list = await subscriptionService.getByCompany(id);
            setSubs(list);
            try {
                const current = await subscriptionService.getActive(id);
                setActive(current);
            } catch {
                setActive(null);
            }
        } catch (err) {
            setSubs([]);
            setActive(null);
            setError(getErrorMessage(err, "Failed to load subscriptions"));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (hasCompany) {
            load(companyId);
        } else {
            setSubs([]);
            setActive(null);
        }
    }, [hasCompany, companyId, load]);

    const handleSearch = (e: FormEvent) => {
        e.preventDefault();
        const value = companyInput.trim();
        router.push(value ? `/subscriptions?companyId=${encodeURIComponent(value)}` : "/subscriptions");
    };

    const handleCancel = async (sub: SubscriptionResponseDto) => {
        const message =
            sub.status === "UPCOMING"
                ? `Cancel the upcoming "${sub.plan.planName}" plan? It will not start after the current plan ends.`
                : `Cancel the "${sub.plan.planName}" subscription?`;

        if (!window.confirm(message)) return;
        setBusyId(sub.id);
        try {
            await subscriptionService.cancel(sub.id);
            await load(companyId);
        } catch (err) {
            setError(getErrorMessage(err, "Could not cancel the subscription"));
        } finally {
            setBusyId(null);
        }
    };

    return (
        <div className="bl-page subscriptions-page">
            <div className="bl-header">
                <div>
                    <h1 className="bl-title">Subscriptions</h1>
                    <p className="bl-subtitle">View a company's current plan and subscription history.</p>
                </div>
                <div className="bl-inline">
                    {hasCompany && (
                        <button
                            className="bl-btn bl-btn-primary"
                            onClick={() => setShowChange(true)}
                        >
                            Change plan
                        </button>
                    )}
                    <button
                        className="bl-btn bl-btn-secondary"
                        onClick={() =>
                            router.push(
                                hasCompany
                                    ? `/super-admin/subscriptions/create?companyId=${companyId}`
                                    : "/super-admin/subscriptions/create"
                            )
                        }
                    >
                        + New subscription
                    </button>
                </div>
            </div>

            <form className="bl-card subscriptions-search" onSubmit={handleSearch}>
                <label className="bl-label" htmlFor="companyId">Company ID</label>
                <div className="bl-inline">
                    <input
                        id="companyId"
                        className="bl-input"
                        type="number"
                        min={1}
                        value={companyInput}
                        placeholder="Enter company id"
                        onChange={(e) => setCompanyInput(e.target.value)}
                    />
                    <button type="submit" className="bl-btn bl-btn-primary">Load</button>
                    {hasCompany && (
                        <button
                            type="button"
                            className="bl-btn bl-btn-secondary"
                            onClick={() => load(companyId)}
                            disabled={loading}
                        >
                            Refresh
                        </button>
                    )}
                </div>
            </form>

            {error && <div className="bl-alert bl-alert-error">{error}</div>}

            {!hasCompany ? (
                <div className="bl-empty">Enter a company ID to see its subscriptions.</div>
            ) : loading ? (
                <div className="bl-empty">Loading subscriptions...</div>
            ) : (
                <>
                    <div className="bl-card subscriptions-current">
                        <div className="subscriptions-current-label">Current plan</div>
                        {active ? (
                            <>
                                <div className="subscriptions-current-name">{active.plan.planName}</div>
                                <div className="subscriptions-current-meta">
                                    {formatDate(active.startDate)} – {formatDate(active.endDate)} ·{" "}
                                    {formatPrice(active.pricePaid, active.currency)}
                                </div>
                                <ul className="bl-chips">
                                    {active.plan.features.map((f, i) => (
                                        <li key={`${f}-${i}`} className="bl-chip">{f}</li>
                                    ))}
                                </ul>
                                <div className="bl-row-actions">
                                    <button
                                        className="bl-btn bl-btn-secondary bl-btn-sm"
                                        onClick={() => setShowChange(true)}
                                    >
                                        Change plan
                                    </button>
                                </div>
                            </>
                        ) : (
                            <>
                                <div className="subscriptions-current-none">No active subscription.</div>
                                <div className="bl-row-actions">
                                    <button
                                        className="bl-btn bl-btn-primary bl-btn-sm"
                                        onClick={() => setShowChange(true)}
                                    >
                                        Activate a plan
                                    </button>
                                </div>
                            </>
                        )}
                    </div>

                    {upcoming && (
                        <div className="bl-card subscriptions-current subscriptions-upcoming">
                            <div className="subscriptions-current-label">Upcoming plan</div>
                            <div className="subscriptions-current-name">{upcoming.plan.planName}</div>
                            <div className="subscriptions-current-meta">
                                Starts {formatDate(upcoming.startDate)} – ends {formatDate(upcoming.endDate)} ·{" "}
                                {formatPrice(upcoming.pricePaid, upcoming.currency)}
                            </div>
                            <div className="bl-row-actions">
                                <button
                                    className="bl-btn bl-btn-danger bl-btn-sm"
                                    disabled={busyId === upcoming.id}
                                    onClick={() => handleCancel(upcoming)}
                                >
                                    Cancel upcoming plan
                                </button>
                            </div>
                        </div>
                    )}

                    {subs.length === 0 ? (
                        <div className="bl-card bl-empty">No subscriptions for this company yet.</div>
                    ) : (
                        <div className="bl-card bl-table-wrap">
                            <table className="bl-table">
                                <thead>
                                    <tr>
                                        <th>Plan</th>
                                        <th>Paid</th>
                                        <th>Start</th>
                                        <th>End</th>
                                        <th>Status</th>
                                        <th className="bl-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {subs.map((sub) => (
                                        <tr key={sub.id}>
                                            <td className="bl-strong">{sub.plan.planName}</td>
                                            <td>{formatPrice(sub.pricePaid, sub.currency)}</td>
                                            <td>{formatDate(sub.startDate)}</td>
                                            <td>{formatDate(sub.endDate)}</td>
                                            <td>
                                                <span className={`bl-badge bl-badge-${sub.status.toLowerCase()}`}>
                                                    {sub.status}
                                                </span>
                                            </td>
                                            <td className="bl-right">
                                                <div className="bl-row-actions">
                                                    <button
                                                        className="bl-btn bl-btn-secondary bl-btn-sm"
                                                        onClick={() => router.push(`/subscriptions/edit/${sub.id}`)}
                                                    >
                                                        View
                                                    </button>
                                                    {(sub.status === "ACTIVE" ||
                                                        sub.status === "PENDING" ||
                                                        sub.status === "UPCOMING") && (
                                                        <button
                                                            className="bl-btn bl-btn-danger bl-btn-sm"
                                                            disabled={busyId === sub.id}
                                                            onClick={() => handleCancel(sub)}
                                                        >
                                                            Cancel
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </>
            )}

            {hasCompany && (
                <ChangePlanModal
                    open={showChange}
                    companyId={companyId}
                    onClose={() => setShowChange(false)}
                    onChanged={() => load(companyId)}
                />
            )}
        </div>
    );
}

export default function SubscriptionsPage() {
    return (
        <Suspense fallback={<div className="bl-page bl-empty">Loading...</div>}>
            <SubscriptionsContent />
        </Suspense>
    );
}