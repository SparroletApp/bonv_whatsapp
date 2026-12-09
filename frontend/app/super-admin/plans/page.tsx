"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import "./plans.css";
import plansService, { type PlanResponseDto } from "@/app/apiservice/planservice";
import { getErrorMessage } from "@/app/component/errorMessage";
import { formatDuration, formatPrice } from "@/app/component/formatters";

function Plans() {
    const router = useRouter();
    const [plans, setPlans] = useState<PlanResponseDto[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [busyId, setBusyId] = useState<number | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const res = await plansService.getAll();
            setPlans(res);
        } catch (err) {
            setError(getErrorMessage(err, "Failed to load plans"));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const handleDeactivate = async (plan: PlanResponseDto) => {
        if (!window.confirm(`Deactivate "${plan.planName}"? Existing subscriptions are not affected.`)) return;
        setBusyId(plan.id);
        try {
            await plansService.deactivate(plan.id);
            await load();
        } catch (err) {
            setError(getErrorMessage(err, "Could not deactivate the plan"));
        } finally {
            setBusyId(null);
        }
    };

    const handleActivate = async (plan: PlanResponseDto) => {
        setBusyId(plan.id);

        try {
            await plansService.update(plan.id, {
                planName: plan.planName,
                price: plan.price,
                durationInDays: plan.durationInDays,
                features: plan.features,
                userLimit: plan.userLimit,
                contactLimit: plan.contactLimit,
                tagLimit: plan.tagLimit,
                botFlowLimit: plan.botFlowLimit,
                botReplyLimit: plan.botReplyLimit,
                messageLimit: plan.messageLimit,
                campaignLimit: plan.campaignLimit,
                templateLimit: plan.templateLimit,
                active: true,
            });

            await load();
        } catch (err) {
            setError(getErrorMessage(err, "Could not activate the plan"));
        } finally {
            setBusyId(null);
        }
    };

    return (
        <div className="bl-page plans-page">
            <div className="bl-header">
                <div>
                    <h1 className="bl-title">Plans</h1>
                    <p className="bl-subtitle">Manage the subscription plans companies can buy.</p>
                </div>
                <button className="bl-btn bl-btn-primary" onClick={() => router.push("/super-admin/plans/create")}>
                    + Create plan
                </button>
            </div>

            {error && <div className="bl-alert bl-alert-error">{error}</div>}

            {loading ? (
                <div className="bl-empty">Loading plans...</div>
            ) : plans.length === 0 ? (
                <div className="bl-card bl-empty">No plans yet. Create your first plan.</div>
            ) : (
                <div className="bl-card bl-table-wrap">
                    <table className="bl-table">
                        <thead>
                            <tr>
                                <th>Plan</th>
                                <th>Price</th>
                                <th>Duration</th>
                                <th>Features</th>
                                <th>Status</th>
                                <th className="bl-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {plans.map((plan) => (
                                <tr key={plan.id}>
                                    <td className="bl-strong">{plan.planName}</td>
                                    <td>{formatPrice(plan.price)}</td>
                                    <td>{formatDuration(plan.durationInDays)}</td>
                                    <td>
                                        <ul className="bl-chips bl-chips-compact">
                                            {plan.features.map((f, i) => (
                                                <li key={`${f}-${i}`} className="bl-chip">{f}</li>
                                            ))}
                                        </ul>
                                    </td>
                                    <td>
                                        <span className={`bl-badge ${plan.active ? "bl-badge-active" : "bl-badge-inactive"}`}>
                                            {plan.active ? "Active" : "Inactive"}
                                        </span>
                                    </td>
                                    <td className="bl-right">
                                        <div className="bl-row-actions">
                                            <button
                                                className="bl-btn bl-btn-secondary bl-btn-sm"
                                                onClick={() => {
                                                    localStorage.setItem("plans_edit_id", String(plan.id));
                                                    router.push("/super-admin/plans/edit");
                                                }}
                                            >
                                                Edit
                                            </button>
                                            {plan.active ? (
                                                <button
                                                    className="bl-btn bl-btn-danger bl-btn-sm"
                                                    disabled={busyId === plan.id}
                                                    onClick={() => handleDeactivate(plan)}
                                                >
                                                    Deactivate
                                                </button>
                                            ) : (
                                                <button
                                                    className="bl-btn bl-btn-secondary bl-btn-sm"
                                                    disabled={busyId === plan.id}
                                                    onClick={() => handleActivate(plan)}
                                                >
                                                    Activate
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
        </div>
    );
}

export default Plans;