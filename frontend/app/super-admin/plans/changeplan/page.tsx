
"use client";

import { useCallback, useEffect, useState } from "react";
import api from "@/app/apiservice/apiservice";
import type { PlanResponseDto } from "@/app/apiservice/planservice";
import subscriptionService, {
    type SubscriptionResponseDto,
} from "@/app/apiservice/subscriptionservice";
import { getErrorMessage } from "@/app/component/errorMessage";
import { formatDate, formatPrice } from "@/app/component/formatters";
import "./changeplan.css";

interface ChangePlanModalProps {
    open: boolean;
    companyId: number;
    onClose: () => void;
    onChanged?: () => void;
}

type Kind = "CURRENT" | "UPGRADE" | "DOWNGRADE" | "NEW";

export default function ChangePlanModal({
    open,
    companyId,
    onClose,
    onChanged,
}: ChangePlanModalProps) {
    const [plans, setPlans] = useState<PlanResponseDto[]>([]);
    const [subs, setSubs] = useState<SubscriptionResponseDto[]>([]);
    const [active, setActive] = useState<SubscriptionResponseDto | null>(null);

    const [loading, setLoading] = useState(false);
    const [busyPlanId, setBusyPlanId] = useState<number | null>(null);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [selectedPlan, setSelectedPlan] = useState<PlanResponseDto | null>(null);

    const upcoming = subs.find((s) => s.status === "UPCOMING") ?? null;

    const load = useCallback(async () => {
        setLoading(true);
        setError("");

        try {
            const [planList, subList] = await Promise.all([
                api.get<PlanResponseDto[]>("/plans"),
                subscriptionService.getByCompany(companyId),
            ]);

            setPlans(planList);
            setSubs(subList);

            try {
                setActive(await subscriptionService.getActive(companyId));
            } catch {
                setActive(null);
            }
        } catch (err) {
            setError(getErrorMessage(err, "Failed to load plans"));
        } finally {
            setLoading(false);
        }
    }, [companyId]);

    useEffect(() => {
        if (open) {
            setSuccess("");
            setError("");
            setSelectedPlan(null);
            load();
        }
    }, [open, load]);

    useEffect(() => {
        if (!open) return;

        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape" && busyPlanId === null) {
                if (selectedPlan) {
                    setSelectedPlan(null);
                } else {
                    onClose();
                }
            }
        };

        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        document.addEventListener("keydown", onKey);

        return () => {
            document.removeEventListener("keydown", onKey);
            document.body.style.overflow = previousOverflow;
        };
    }, [open, busyPlanId, selectedPlan, onClose]);

    if (!open) return null;

    const kindOf = (plan: PlanResponseDto): Kind => {
        if (!active) return "NEW";

        if (plan.id === active.plan.id) {
            return "CURRENT";
        }

        return plan.price > active.plan.price ? "UPGRADE" : "DOWNGRADE";
    };

    const buttonLabel = (kind: Kind) => {
        switch (kind) {
            case "CURRENT":
                return "Renew this plan";
            case "UPGRADE":
                return "Upgrade plan";
            case "DOWNGRADE":
                return "Choose this plan";
            default:
                return "Activate plan";
        }
    };

    const hint = (kind: Kind) => {
        switch (kind) {
            case "CURRENT":
                return active
                    ? `Renewal starts ${formatDate(active.endDate)}`
                    : "";
            case "UPGRADE":
                return "Starts immediately. Your current plan will be cancelled.";
            case "DOWNGRADE":
                return active
                    ? `Starts ${formatDate(active.endDate)}, after your current plan ends.`
                    : "";
            default:
                return "Your subscription starts immediately.";
        }
    };

    const handleConfirmChange = async () => {
        if (!selectedPlan) return;

        const plan = selectedPlan;

        setBusyPlanId(plan.id);
        setError("");
        setSuccess("");

        try {
            const result = await subscriptionService.changeByAdmin(
                companyId,
                plan.id
            );

            setSuccess(
                result.status === "ACTIVE"
                    ? `"${plan.planName}" is now active.`
                    : `"${plan.planName}" will start on ${formatDate(result.startDate)}.`
            );

            setSelectedPlan(null);

            await load();
            onChanged?.();
        } catch (err) {
            setError(getErrorMessage(err, "Could not change the plan"));
        } finally {
            setBusyPlanId(null);
        }
    };

    const selectedKind = selectedPlan ? kindOf(selectedPlan) : null;

    return (
        <div
            className="cp-overlay"
            onClick={() => {
                if (busyPlanId === null) {
                    if (selectedPlan) {
                        setSelectedPlan(null);
                    } else {
                        onClose();
                    }
                }
            }}
            role="presentation"
        >
            <div
                className="cp-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="cp-modal-title"
                onClick={(e) => e.stopPropagation()}
            >
                {/* HEADER */}
                <div className="cp-modal-header">
                    <div>
                        <div className="cp-eyebrow">SUBSCRIPTION MANAGEMENT</div>
                        <h2 id="cp-modal-title" className="cp-modal-title">
                            Manage your plan
                        </h2>
                        <p className="cp-modal-subtitle">
                            View your active subscription or choose a plan that
                            suits your business.
                        </p>
                    </div>

                    <button
                        type="button"
                        className="cp-close"
                        aria-label="Close"
                        onClick={onClose}
                        disabled={busyPlanId !== null}
                    >
                        ×
                    </button>
                </div>

                <div className="cp-modal-body">
                    {error && (
                        <div className="cp-alert cp-alert-error">
                            {error}
                        </div>
                    )}

                    {success && (
                        <div className="cp-alert cp-alert-success">
                            <span>✓</span> {success}
                        </div>
                    )}

                    {loading ? (
                        <div className="cp-loading">
                            <span className="cp-spinner" />
                            Loading subscription plans...
                        </div>
                    ) : (
                        <>
                            {/* ACTIVE SUBSCRIPTION */}
                            <section className="cp-active-section">
                                <div className="cp-section-heading">
                                    <div>
                                        <span className="cp-section-label">
                                            YOUR SUBSCRIPTION
                                        </span>
                                        <h3>Current plan</h3>
                                    </div>
                                    {active && (
                                        <span className="cp-active-status">
                                            <span className="cp-status-dot" />
                                            ACTIVE
                                        </span>
                                    )}
                                </div>

                                {active ? (
                                    <div className="cp-active-card">
                                        <div className="cp-active-main">
                                            <div className="cp-active-icon">
                                                <svg
                                                    viewBox="0 0 24 24"
                                                    fill="none"
                                                    aria-hidden="true"
                                                >
                                                    <path
                                                        d="M12 2.8 19.5 6v5.1c0 5-3.2 8.2-7.5 10.1-4.3-1.9-7.5-5.1-7.5-10.1V6L12 2.8Z"
                                                        stroke="currentColor"
                                                        strokeWidth="1.7"
                                                        strokeLinejoin="round"
                                                    />
                                                    <path
                                                        d="m8.7 12 2.1 2.1 4.6-4.7"
                                                        stroke="currentColor"
                                                        strokeWidth="1.7"
                                                        strokeLinecap="round"
                                                        strokeLinejoin="round"
                                                    />
                                                </svg>
                                            </div>

                                            <div className="cp-active-info">
                                                <span className="cp-active-caption">
                                                    CURRENTLY SUBSCRIBED TO
                                                </span>
                                                <h3>{active.plan.planName}</h3>
                                                <div className="cp-active-dates">
                                                    {formatDate(active.startDate)}
                                                    <span>→</span>
                                                    {formatDate(active.endDate)}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="cp-active-price">
                                            <strong>
                                                {formatPrice(
                                                    active.pricePaid,
                                                    active.currency
                                                )}
                                            </strong>
                                            <span>Amount paid</span>
                                        </div>

                                        {active.plan.features?.length > 0 && (
                                            <div className="cp-active-features">
                                                {active.plan.features.map((feature, i) => (
                                                    <span key={`${feature}-${i}`}>
                                                        <span>✓</span> {feature}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    <div className="cp-no-active">
                                        <div className="cp-no-active-icon">↗</div>
                                        <div>
                                            <strong>No active subscription</strong>
                                            <p>
                                                Choose a plan below to activate your subscription.
                                            </p>
                                        </div>
                                    </div>
                                )}
                            </section>

                            {/* UPCOMING PLAN */}
                            {upcoming && (
                                <div className="cp-upcoming-card">
                                    <div>
                                        <span className="cp-upcoming-label">
                                            UPCOMING SUBSCRIPTION
                                        </span>
                                        <h4>{upcoming.plan.planName}</h4>
                                        <p>
                                            Starts {formatDate(upcoming.startDate)}
                                        </p>
                                    </div>
                                    <span className="cp-upcoming-badge">
                                        SCHEDULED
                                    </span>
                                </div>
                            )}

                            {/* AVAILABLE PLANS */}
                            <section className="cp-plans-section">
                                <div className="cp-section-heading">
                                    <div>
                                        <span className="cp-section-label">
                                            EXPLORE YOUR OPTIONS
                                        </span>
                                        <h3>Choose a plan</h3>
                                    </div>
                                    <span className="cp-plan-count">
                                        {plans.length} {plans.length === 1 ? "Plan" : "Plans"} available
                                    </span>
                                </div>

                                {plans.length === 0 ? (
                                    <div className="cp-empty">
                                        No active plans available.
                                    </div>
                                ) : (
                                    <div className="cp-grid">
                                        {plans.map((plan) => {
                                            const kind = kindOf(plan);
                                            const isCurrent = kind === "CURRENT";
                                            const isUpcoming = upcoming?.plan.id === plan.id;

                                            return (
                                                <div
                                                    key={plan.id}
                                                    className={`cp-card ${
                                                        isCurrent ? "cp-card-current" : ""
                                                    } ${
                                                        isUpcoming ? "cp-card-queued" : ""
                                                    }`}
                                                >
                                                    <div className="cp-card-top">
                                                        <div>
                                                            <span className="cp-card-caption">
                                                                {isCurrent
                                                                    ? "YOUR PLAN"
                                                                    : kind === "UPGRADE"
                                                                    ? "UPGRADE OPTION"
                                                                    : kind === "DOWNGRADE"
                                                                    ? "ALTERNATIVE PLAN"
                                                                    : "GET STARTED"}
                                                            </span>
                                                            <h3 className="cp-name">
                                                                {plan.planName}
                                                            </h3>
                                                        </div>

                                                        {isCurrent && (
                                                            <span className="cp-badge cp-badge-current">
                                                                ✓ ACTIVE
                                                            </span>
                                                        )}

                                                        {isUpcoming && (
                                                            <span className="cp-badge cp-badge-upcoming">
                                                                UPCOMING
                                                            </span>
                                                        )}
                                                    </div>

                                                    <div className="cp-price">
                                                        {formatPrice(plan.price, "INR")}
                                                        <span className="cp-duration">
                                                            / {plan.durationInDays} days
                                                        </span>
                                                    </div>

                                                    <div className="cp-card-divider" />

                                                    <div className="cp-feature-heading">
                                                        What's included
                                                    </div>

                                                    <ul className="cp-features">
                                                        {plan.features?.length ? (
                                                            plan.features.map((feature, i) => (
                                                                <li key={`${feature}-${i}`}>
                                                                    <span className="cp-check">✓</span>
                                                                    {feature}
                                                                </li>
                                                            ))
                                                        ) : (
                                                            <li className="cp-no-features">
                                                                No features listed
                                                            </li>
                                                        )}
                                                    </ul>

                                                    <div className="cp-hint">
                                                        {hint(kind)}
                                                    </div>

                                                    <button
                                                        type="button"
                                                        className={`cp-btn ${
                                                            isCurrent
                                                                ? "cp-btn-current"
                                                                : "cp-btn-primary"
                                                        }`}
                                                        disabled={
                                                            busyPlanId !== null ||
                                                            isUpcoming ||
                                                            (isCurrent && Boolean(upcoming))
                                                        }
                                                        onClick={() => {
                                                            setSelectedPlan(plan);
                                                            setError("");
                                                        }}
                                                    >
                                                        {isUpcoming
                                                            ? "Already scheduled"
                                                            : isCurrent && upcoming
                                                            ? "Upcoming plan exists"
                                                            : buttonLabel(kind)}
                                                        {!isUpcoming && !isCurrent && (
                                                            <span>→</span>
                                                        )}
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </section>

                            {/* CUSTOM CONFIRMATION */}
                            {selectedPlan && selectedKind && (
                                <div className="cp-confirm-panel">
                                    <div className="cp-confirm-icon">?</div>

                                    <div className="cp-confirm-content">
                                        <span className="cp-section-label">
                                            CONFIRM YOUR SELECTION
                                        </span>
                                        <h3>
                                            {selectedKind === "UPGRADE"
                                                ? "Upgrade your subscription?"
                                                : selectedKind === "DOWNGRADE"
                                                ? "Switch to another plan?"
                                                : selectedKind === "CURRENT"
                                                ? "Renew your current plan?"
                                                : "Activate this plan?"}
                                        </h3>
                                        <p>
                                            You selected <strong>{selectedPlan.planName}</strong>{" "}
                                            for{" "}
                                            <strong>
                                                {formatPrice(selectedPlan.price, "INR")}
                                            </strong>
                                            , valid for {selectedPlan.durationInDays} days.
                                        </p>
                                        <p className="cp-confirm-hint">
                                            {hint(selectedKind)}
                                        </p>

                                        <div className="cp-confirm-actions">
                                            <button
                                                type="button"
                                                className="cp-cancel-btn"
                                                disabled={busyPlanId !== null}
                                                onClick={() => setSelectedPlan(null)}
                                            >
                                                Go back
                                            </button>

                                            <button
                                                type="button"
                                                className="cp-confirm-btn"
                                                disabled={busyPlanId !== null}
                                                onClick={handleConfirmChange}
                                            >
                                                {busyPlanId === selectedPlan.id
                                                    ? "Processing..."
                                                    : "Confirm plan change →"}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
