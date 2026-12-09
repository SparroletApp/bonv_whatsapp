
"use client";

import { useEffect, useState } from "react";
import Swal from "sweetalert2";

import subscriptionService, {
    type SubscriptionResponseDto,
} from "@/app/apiservice/subscriptionservice";

import planService, {
    type PlanResponseDto,
} from "@/app/apiservice/planservice";

import paymentService, {
    loadRazorpayScript,
    type PaymentOrderDto,
    type PaymentVerifyRequestDto,
} from "@/app/apiservice/paymentservice";

import "./planmodal.css";

interface PlanModalProps {
    open: boolean;
    companyId: number;
    mode: "RENEW" | "CHANGE";
    onClose: () => void;
    onChanged?: () => void;
}

function PlanModal({
    open,
    companyId,
    mode,
    onClose,
    onChanged,
}: PlanModalProps) {
    const [activeSubscription, setActiveSubscription] =
        useState<SubscriptionResponseDto | null>(null);

    const [plans, setPlans] = useState<PlanResponseDto[]>([]);
    const [selectedPlan, setSelectedPlan] =
        useState<PlanResponseDto | null>(null);

    const [loading, setLoading] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        if (open && companyId) {
            loadData();
        }
    }, [open, companyId, mode]);

    const loadData = async () => {
        setLoading(true);
        setError("");

        try {
            const [subscriptionResult, plansResult] = await Promise.all([
                subscriptionService.getActive(companyId).catch(() => null),
                planService.getActive(),
            ]);

            setActiveSubscription(subscriptionResult);
            setPlans(plansResult || []);

            if (mode === "RENEW" && subscriptionResult?.plan) {
                setSelectedPlan(subscriptionResult.plan);
            } else {
                setSelectedPlan(null);
            }
        } catch (err: any) {
            setError(
                err?.response?.data?.message ||
                err?.message ||
                "Unable to load subscription details."
            );
        } finally {
            setLoading(false);
        }
    };

    const formatPrice = (price: number, currency = "INR") => {
        return new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency,
            maximumFractionDigits: 2,
        }).format(price || 0);
    };

    const formatDate = (date?: string | null) => {
        if (!date) return "-";

        return new Date(date).toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
        });
    };

    const getErrorMessage = (err: any, fallback: string) => {
        return (
            err?.response?.data?.message ||
            err?.response?.data?.error ||
            err?.message ||
            fallback
        );
    };

    const handlePayment = async () => {
        if (!selectedPlan) {
            setError("Please select a plan.");
            return;
        }

        if (!companyId || companyId <= 0) {
            setError("Company information is missing. Please login again.");
            return;
        }

        setBusy(true);
        setError("");

        try {
            const scriptLoaded = await loadRazorpayScript();

            if (!scriptLoaded) {
                throw new Error("Unable to load Razorpay. Please check your internet connection.");
            }

            const order: PaymentOrderDto =
                await paymentService.createOrder({
                    companyId,
                    planId: selectedPlan.id,
                });

            if (!order?.razorpayOrderId || !order?.razorpayKeyId) {
                throw new Error("Invalid payment order received from the server.");
            }

            paymentService.openCheckout(order, {
                onSuccess: async (payload: PaymentVerifyRequestDto) => {
                    try {
                        const result = await paymentService.verify(payload);

                        if (
                            result?.status === "ACTIVE" ||
                            result?.status === "UPCOMING"
                        ) {
                            // Stop processing
                            setBusy(false);

                            // Refresh subscription data
                            onChanged?.();

                            // Close modal
                            onClose();

                            // Show success message
                            await Swal.fire({
                                icon: "success",
                                title: "Payment successful!",
                                text:
                                    result.status === "ACTIVE"
                                        ? "Your subscription is now active."
                                        : "Your subscription has been scheduled.",
                                timer: 2000,
                                timerProgressBar: true,
                                showConfirmButton: false,
                            });
                        } else {
                            setBusy(false);

                            setError(
                                "Payment was received, but the subscription status could not be confirmed. Please contact support."
                            );
                        }
                    } catch (err) {
                        setBusy(false);

                        setError(
                            getErrorMessage(
                                err,
                                "Payment verification failed. If your payment was deducted, please contact support."
                            )
                        );
                    }
                },
                onDismiss: () => {
                    setBusy(false);
                },

                onFailed: (message) => {
                    setBusy(false);
                    setError(message || "Payment failed. Please try again.");
                },
            });
        } catch (err) {
            setError(getErrorMessage(err, "Unable to start payment."));
            setBusy(false);
        }
    };

    if (!open) return null;

    return (
        <div className="user-plan-overlay" onClick={onClose}>
            <div
                className="user-plan-modal"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="user-plan-header">
                    <div>
                        <h2>
                            {mode === "RENEW" ? "Renew Subscription" : "Change Plan"}
                        </h2>
                        <p>
                            {mode === "RENEW"
                                ? "Continue enjoying your current plan."
                                : "Choose the subscription plan that suits your business."}
                        </p>
                    </div>

                    <button
                        className="user-plan-close"
                        onClick={onClose}
                        disabled={busy}
                    >
                        ×
                    </button>
                </div>

                <div className="user-plan-body">
                    {loading ? (
                        <div className="user-plan-loading">
                            Loading subscription details...
                        </div>
                    ) : (
                        <>
                            {error && (
                                <div className="user-plan-error">
                                    {error}
                                </div>
                            )}

                            {mode === "RENEW" && activeSubscription && (
                                <div className="user-current-plan">
                                    <span className="user-plan-label">
                                        CURRENT PLAN
                                    </span>

                                    <h3>{activeSubscription.plan.planName}</h3>

                                    <div className="user-plan-price">
                                        {formatPrice(
                                            activeSubscription.pricePaid,
                                            activeSubscription.currency || "INR"
                                        )}
                                        <span> / subscription</span>
                                    </div>

                                    <div className="user-plan-details">
                                        <div>
                                            <span>Started</span>
                                            <strong>
                                                {formatDate(activeSubscription.startDate)}
                                            </strong>
                                        </div>

                                        <div>
                                            <span>Expires</span>
                                            <strong>
                                                {formatDate(activeSubscription.endDate)}
                                            </strong>
                                        </div>

                                        <div>
                                            <span>Status</span>
                                            <strong className="user-plan-status">
                                                {activeSubscription.status}
                                            </strong>
                                        </div>
                                    </div>

                                    <button
                                        className={`user-plan-card ${selectedPlan?.id === activeSubscription.plan.id
                                                ? "selected"
                                                : ""
                                            }`}
                                        onClick={() =>
                                            setSelectedPlan(activeSubscription.plan)
                                        }
                                    >
                                        <span>
                                            {selectedPlan?.id === activeSubscription.plan.id
                                                ? "Selected for renewal"
                                                : "Select this plan"}
                                        </span>
                                    </button>
                                </div>
                            )}

                            {mode === "RENEW" && !activeSubscription && (
                                <div className="user-plan-error">
                                    No active subscription was found. Please use Change Plan
                                    to select a subscription.
                                </div>
                            )}

                            {mode === "CHANGE" && (
                                <div className="user-plan-list">
                                    {plans.map((plan) => (
                                        <button
                                            key={plan.id}
                                            className={`user-plan-option ${selectedPlan?.id === plan.id
                                                    ? "selected"
                                                    : ""
                                                }`}
                                            onClick={() => setSelectedPlan(plan)}
                                        >
                                            <div className="user-plan-option-top">
                                                <div>
                                                    <h3>{plan.planName}</h3>
                                                    <p>{plan.durationInDays} days subscription</p>
                                                </div>

                                                <div className="user-plan-option-price">
                                                    {formatPrice(plan.price, "INR")}
                                                </div>
                                            </div>

                                            {selectedPlan?.id === plan.id && (
                                                <span className="user-plan-selected">
                                                    Selected
                                                </span>
                                            )}
                                        </button>
                                    ))}
                                </div>
                            )}

                            {selectedPlan && (
                                <div className="user-plan-payment">
                                    <div>
                                        <span>Selected plan</span>
                                        <strong>{selectedPlan.planName}</strong>
                                    </div>

                                    <div>
                                        <span>Amount payable</span>
                                        <strong>
                                            {formatPrice(selectedPlan.price, "INR")}
                                        </strong>
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>

                <div className="user-plan-footer">
                    <button
                        className="user-plan-cancel"
                        onClick={onClose}
                        disabled={busy}
                    >
                        Cancel
                    </button>

                    <button
                        className="user-plan-pay"
                        onClick={handlePayment}
                        disabled={
                            loading ||
                            busy ||
                            !selectedPlan ||
                            (mode === "RENEW" && !activeSubscription)
                        }
                    >
                        {busy
                            ? "Processing..."
                            : `Pay ${selectedPlan
                                ? formatPrice(selectedPlan.price, "INR")
                                : ""}`}
                    </button>
                </div>
            </div>
        </div>
    );
}

export default PlanModal;
