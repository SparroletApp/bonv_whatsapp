"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import "./edit-subscription.css";
import "@/app/_billing/billing-common.css";
import subscriptionService, {
    type SubscriptionResponseDto,
} from "@/app/apiservice/subscriptionservice";
import { getErrorMessage } from "@/app/component/errorMessage";
import { formatDate, formatDuration, formatPrice } from "@/app/component/formatters";

// The backend has no "update subscription" endpoint (plans change by buying a new one),
// so this page shows the subscription's details and lets you cancel it.
function EditSubscription() {
    const router = useRouter();
    const { id } = useParams<{ id: string }>();
    const subId = Number(id);

    const [sub, setSub] = useState<SubscriptionResponseDto | null>(null);
    const [loading, setLoading] = useState(true);
    const [cancelling, setCancelling] = useState(false);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        if (!Number.isFinite(subId)) {
            setError("Invalid subscription id");
            setLoading(false);
            return;
        }
        setLoading(true);
        try {
            const res = await subscriptionService.getById(subId);
            setSub(res);
        } catch (err) {
            setError(getErrorMessage(err, "Failed to load the subscription"));
        } finally {
            setLoading(false);
        }
    }, [subId]);

    useEffect(() => {
        load();
    }, [load]);

    const handleCancel = async () => {
        if (!sub || !window.confirm(`Cancel the "${sub.plan.planName}" subscription?`)) return;
        setCancelling(true);
        setError("");
        try {
            const res = await subscriptionService.cancel(sub.id);
            setSub(res);
        } catch (err) {
            setError(getErrorMessage(err, "Could not cancel the subscription"));
        } finally {
            setCancelling(false);
        }
    };

    const backUrl = sub ? `/subscriptions?companyId=${sub.companyId}` : "/subscriptions";
    const canCancel = sub && (sub.status === "ACTIVE" || sub.status === "PENDING");

    return (
        <div className="bl-page edit-subscription-page">
            <div className="bl-header">
                <div>
                    <h1 className="bl-title">Subscription details</h1>
                    <p className="bl-subtitle">To change plans, buy a new subscription. It starts when the current one ends.</p>
                </div>
            </div>

            {error && <div className="bl-alert bl-alert-error">{error}</div>}
            {loading && <div className="bl-empty">Loading subscription...</div>}

            {sub && (
                <div className="bl-card">
                    <div className="subscription-detail-head">
                        <div>
                            <div className="subscription-detail-name">{sub.plan.planName}</div>
                            <div className="subscription-detail-company">{sub.companyName}</div>
                        </div>
                        <span className={`bl-badge bl-badge-${sub.status.toLowerCase()}`}>{sub.status}</span>
                    </div>

                    <dl className="subscription-detail-grid">
                        <div>
                            <dt>Amount paid</dt>
                            <dd>{formatPrice(sub.pricePaid, sub.currency)}</dd>
                        </div>
                        <div>
                            <dt>Duration</dt>
                            <dd>{formatDuration(sub.plan.durationInDays)}</dd>
                        </div>
                        <div>
                            <dt>Start date</dt>
                            <dd>{formatDate(sub.startDate)}</dd>
                        </div>
                        <div>
                            <dt>End date</dt>
                            <dd>{formatDate(sub.endDate)}</dd>
                        </div>
                        <div>
                            <dt>Payment ID</dt>
                            <dd>{sub.paymentId ?? "—"}</dd>
                        </div>
                    </dl>

                    <div className="subscription-detail-features">Included features</div>
                    <ul className="bl-chips">
                        {sub.plan.features.map((f, i) => (
                            <li key={`${f}-${i}`} className="bl-chip">{f}</li>
                        ))}
                    </ul>

                    <div className="bl-actions">
                        <button className="bl-btn bl-btn-secondary" onClick={() => router.push(backUrl)}>
                            Back
                        </button>
                        {canCancel && (
                            <button className="bl-btn bl-btn-danger" disabled={cancelling} onClick={handleCancel}>
                                {cancelling ? "Cancelling..." : "Cancel subscription"}
                            </button>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

export default EditSubscription;