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
    /** called after a successful change so the parent page can reload */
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

    const upcoming = subs.find((s) => s.status === "UPCOMING") ?? null;

    const load = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            // GET /api/plans returns only active plans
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

    // load every time the popup opens
    useEffect(() => {
        if (open) {
            setSuccess("");
            load();
        }
    }, [open, load]);

    // close on Escape + lock page scroll while open
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape" && busyPlanId === null) onClose();
        };
        document.addEventListener("keydown", onKey);
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.removeEventListener("keydown", onKey);
            document.body.style.overflow = prevOverflow;
        };
    }, [open, busyPlanId, onClose]);

    if (!open) return null;

    const kindOf = (plan: PlanResponseDto): Kind => {
        if (!active) return "NEW";
        if (plan.id === active.plan.id) return "CURRENT";
        return plan.price > active.plan.price ? "UPGRADE" : "DOWNGRADE";
    };

    const buttonLabel = (kind: Kind) => {
        switch (kind) {
            case "CURRENT":
                return "Renew after current plan";
            case "UPGRADE":
                return "Upgrade now";
            case "DOWNGRADE":
                return "Switch after current plan";
            default:
                return "Activate plan";
        }
    };

    const hint = (kind: Kind) => {
        switch (kind) {
            case "CURRENT":
                return active ? `Renewal starts ${formatDate(active.endDate)}` : "";
            case "UPGRADE":
                return "Starts now. Your current plan is cancelled.";
            case "DOWNGRADE":
                return active ? `Starts ${formatDate(active.endDate)}, after your current plan.` : "";
            default:
                return "Starts immediately.";
        }
    };

    const handleChange = async (plan: PlanResponseDto) => {
        const kind = kindOf(plan);
        const msg =
            kind === "UPGRADE"
                ? `Upgrade to "${plan.planName}" now? The current plan will be cancelled.`
                : kind === "NEW"
                ? `Activate "${plan.planName}" now?`
                : `Queue "${plan.planName}" to start after the current plan ends?`;

        if (!window.confirm(msg)) return;

        setBusyPlanId(plan.id);
        setError("");
        setSuccess("");
        try {
            const result = await subscriptionService.changeByAdmin(companyId, plan.id);
            setSuccess(
                result.status === "ACTIVE"
                    ? `"${plan.planName}" is now active.`
                    : `"${plan.planName}" will start on ${formatDate(result.startDate)}.`
            );
            await load();
            onChanged?.();
        } catch (err) {
            setError(getErrorMessage(err, "Could not change the plan"));
        } finally {
            setBusyPlanId(null);
        }
    };

    return (
        <div
            className="cp-overlay"
            onClick={() => busyPlanId === null && onClose()}
            role="presentation"
        >
            <div
                className="cp-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="cp-modal-title"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="cp-modal-header">
                    <div>
                        <h2 id="cp-modal-title" className="cp-modal-title">Change plan</h2>
                        <p className="cp-modal-subtitle">
                            Upgrades start now. Downgrades and renewals start after the current plan ends.
                        </p>
                    </div>
                    <button
                        className="cp-close"
                        aria-label="Close"
                        onClick={onClose}
                        disabled={busyPlanId !== null}
                    >
                        ×
                    </button>
                </div>

                <div className="cp-modal-body">
                    {error && <div className="bl-alert bl-alert-error">{error}</div>}
                    {success && <div className="bl-alert bl-alert-success">{success}</div>}

                    {loading ? (
                        <div className="bl-empty">Loading plans...</div>
                    ) : plans.length === 0 ? (
                        <div className="bl-empty">No active plans available.</div>
                    ) : (
                        <div className="cp-grid">
                            {plans.map((plan) => {
                                const kind = kindOf(plan);
                                const isCurrent = kind === "CURRENT";
                                const isUpcoming = upcoming?.plan.id === plan.id;

                                return (
                                    <div
                                        key={plan.id}
                                        className={`cp-card ${isCurrent ? "cp-card-current" : ""}`}
                                    >
                                        <div className="cp-card-top">
                                            <h3 className="cp-name">{plan.planName}</h3>
                                            {isCurrent && (
                                                <span className="cp-badge cp-badge-current">✓ Current plan</span>
                                            )}
                                            {isUpcoming && (
                                                <span className="cp-badge cp-badge-upcoming">Upcoming</span>
                                            )}
                                        </div>

                                        <div className="cp-price">
                                            {formatPrice(plan.price, "INR")}
                                            <span className="cp-duration"> / {plan.durationInDays} days</span>
                                        </div>

                                        <ul className="cp-features">
                                            {plan.features.map((f, i) => (
                                                <li key={`${f}-${i}`}>{f}</li>
                                            ))}
                                        </ul>

                                        <div className="cp-hint">{hint(kind)}</div>

                                        <button
                                            className={`bl-btn ${isCurrent ? "bl-btn-secondary" : "bl-btn-primary"} cp-btn`}
                                            disabled={busyPlanId !== null || isUpcoming}
                                            onClick={() => handleChange(plan)}
                                        >
                                            {isUpcoming
                                                ? "Already queued"
                                                : busyPlanId === plan.id
                                                ? "Please wait..."
                                                : buttonLabel(kind)}
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}