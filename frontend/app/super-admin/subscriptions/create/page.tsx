"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import "./create-subscriptions.css";
import "@/app/_billing/billing-common.css";
import plansService, { type PlanResponseDto } from "@/app/apiservice/planservice";
import paymentService, { loadRazorpayScript } from "@/app/apiservice/paymentservice";
import { getErrorMessage } from "@/app/component/errorMessage";
import { formatDuration, formatPrice } from "@/app/component/formatters";

function CreateSubscriptionContent() {
    const router = useRouter();
    const searchParams = useSearchParams();

    const [companyId, setCompanyId] = useState(searchParams?.get("companyId") ?? "");
    const [plans, setPlans] = useState<PlanResponseDto[]>([]);
    const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null);
    const [loading, setLoading] = useState(true);
    const [paying, setPaying] = useState(false);
    const [error, setError] = useState("");
    const [info, setInfo] = useState("");

    useEffect(() => {
        plansService
            .getActive()
            .then((res) => setPlans(res))
            .catch((err) => setError(getErrorMessage(err, "Failed to load plans")))
            .finally(() => setLoading(false));
    }, []);

    const selectedPlan = plans.find((p) => p.id === selectedPlanId) ?? null;

    const goToSubscriptions = (id: string) => router.push(`/subscriptions?companyId=${id}`);

    const handlePay = async () => {
        setError("");
        setInfo("");

        const companyNum = Number(companyId);
        if (!Number.isInteger(companyNum) || companyNum <= 0) {
            setError("Enter a valid company ID");
            return;
        }
        if (!selectedPlan) {
            setError("Select a plan");
            return;
        }

        setPaying(true);
        try {
            const loaded = await loadRazorpayScript();
            if (!loaded) {
                throw new Error("Could not load Razorpay checkout. Check your internet connection.");
            }

            const order = await paymentService.createOrder({
                companyId: companyNum,
                planId: selectedPlan.id,
            });

            paymentService.openCheckout(order, {
                onSuccess: async (payload) => {
                    try {
                        await paymentService.verify(payload);
                        goToSubscriptions(String(companyNum));
                    } catch (err) {
                        setError(
                            `${getErrorMessage(err, "Verification failed")}. If money was deducted, the ` +
                            `subscription will activate automatically in a moment.`
                        );
                        setPaying(false);
                    }
                },
                onDismiss: () => {
                    setInfo("Payment was cancelled. You have not been charged.");
                    setPaying(false);
                },
                onFailed: (message) => {
                    setError(`Payment failed: ${message}`);
                    setPaying(false);
                },
            });
        } catch (err) {
            setError(getErrorMessage(err, "Could not start the payment"));
            setPaying(false);
        }
    };

    return (
        <div className="bl-page create-subscription-page">
            <div className="bl-header">
                <div>
                    <h1 className="bl-title">New subscription</h1>
                    <p className="bl-subtitle">Choose a plan and pay securely with Razorpay.</p>
                </div>
            </div>

            {error && <div className="bl-alert bl-alert-error">{error}</div>}
            {info && <div className="bl-alert bl-alert-info">{info}</div>}

            <div className="bl-card bl-form">
                <div className="bl-field">
                    <label className="bl-label" htmlFor="companyId">Company ID</label>
                    <input
                        id="companyId"
                        className="bl-input"
                        type="number"
                        min={1}
                        value={companyId}
                        placeholder="Enter company id"
                        onChange={(e) => setCompanyId(e.target.value)}
                    />
                </div>
            </div>

            {loading ? (
                <div className="bl-empty">Loading plans...</div>
            ) : plans.length === 0 ? (
                <div className="bl-card bl-empty">No plans are available right now.</div>
            ) : (
                <div className="plan-grid">
                    {plans.map((plan) => {
                        const selected = plan.id === selectedPlanId;
                        return (
                            <button
                                type="button"
                                key={plan.id}
                                className={`plan-card ${selected ? "plan-card-selected" : ""}`}
                                onClick={() => setSelectedPlanId(plan.id)}
                                aria-pressed={selected}
                            >
                                <div className="plan-card-name">{plan.planName}</div>
                                <div className="plan-card-price">{formatPrice(plan.price)}</div>
                                <div className="plan-card-duration">{formatDuration(plan.durationInDays)}</div>
                                <ul className="plan-card-features">
                                    {plan.features.map((f, i) => (
                                        <li key={`${f}-${i}`}>{f}</li>
                                    ))}
                                </ul>
                            </button>
                        );
                    })}
                </div>
            )}

            <div className="bl-actions">
                <button
                    className="bl-btn bl-btn-secondary"
                    disabled={paying}
                    onClick={() => router.push(companyId ? `/subscriptions?companyId=${companyId}` : "/subscriptions")}
                >
                    Cancel
                </button>
                <button
                    className="bl-btn bl-btn-primary"
                    disabled={paying || !selectedPlan}
                    onClick={handlePay}
                >
                    {paying
                        ? "Processing..."
                        : selectedPlan
                            ? `Pay ${formatPrice(selectedPlan.price)}`
                            : "Select a plan"}
                </button>
            </div>
        </div>
    );
}

export default function CreateSubscriptionPage() {
    return (
        <Suspense fallback={<div className="bl-page bl-empty">Loading...</div>}>
            <CreateSubscriptionContent />
        </Suspense>
    );
}