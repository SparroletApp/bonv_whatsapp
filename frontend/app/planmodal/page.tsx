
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
                err?.response?.data?.error ||
                err?.message ||
                "Unable to load plans."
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
                throw new Error(
                    "Unable to load Razorpay. Please check your internet connection."
                );
            }

            const order: PaymentOrderDto =
                await paymentService.createOrder({
                    companyId,
                    planId: selectedPlan.id,
                });

            if (!order?.razorpayOrderId || !order?.razorpayKeyId) {
                throw new Error(
                    "Invalid payment order received from the server."
                );
            }

            paymentService.openCheckout(order, {
                onSuccess: async (payload: PaymentVerifyRequestDto) => {
                    try {
                        const result = await paymentService.verify(payload);

                        if (
                            result?.status === "ACTIVE" ||
                            result?.status === "UPCOMING"
                        ) {
                            setBusy(false);
                            onClose();

                            await Swal.fire({
                                icon: "success",
                                title: "Payment Successful!",
                                text:
                                    result.status === "ACTIVE"
                                        ? "Your subscription is now active."
                                        : "Your subscription has been scheduled.",
                                timer: 2000,
                                timerProgressBar: true,
                                showConfirmButton: false,
                            });

                            onChanged?.();
                        } else {
                            setBusy(false);

                            setError(
                                "Payment received, but subscription status could not be confirmed. Please contact support."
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
            setBusy(false);

            setError(
                getErrorMessage(err, "Unable to start payment.")
            );
        }
    };

    if (!open) return null;

    return (
        <div
            className="user-plan-overlay"
            onClick={() => !busy && onClose()}
        >
            <div
                className="user-plan-modal"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="user-plan-header">
                    <div>
                        <span className="user-plan-eyebrow">
                            SUBSCRIPTION
                        </span>

                        <h2>
                            {mode === "RENEW"
                                ? "Renew Your Plan"
                                : "Choose Your Plan"}
                        </h2>

                        <p>
                            {mode === "RENEW"
                                ? "Continue enjoying your current subscription."
                                : "Select a plan and complete your payment."}
                        </p>
                    </div>

                    <button
                        type="button"
                        className="user-plan-close"
                        onClick={onClose}
                        disabled={busy}
                    >
                        ×
                    </button>
                </div>

                {/* Body */}
                <div className="user-plan-body">

                    {loading ? (
                        <div className="user-plan-loading">
                            <div className="user-plan-spinner"></div>
                            <p>Loading available plans...</p>
                        </div>
                    ) : (
                        <>
                            {error && (
                                <div className="user-plan-error">
                                    <i className="bi bi-exclamation-circle"></i>
                                    {error}
                                </div>
                            )}

                            {mode === "CHANGE" && (
                                <div className="user-plan-list">
                                    {plans.length === 0 ? (
                                        <div className="user-plan-empty">
                                            No active plans available.
                                        </div>
                                    ) : (
                                        plans.map((plan) => {
                                            const isSelected =
                                                selectedPlan?.id === plan.id;

                                            return (
                                                <button
                                                    type="button"
                                                    key={plan.id}
                                                    className={`user-plan-option ${
                                                        isSelected ? "selected" : ""
                                                    }`}
                                                    onClick={() => {
                                                        setSelectedPlan(plan);
                                                        setError("");
                                                    }}
                                                    disabled={busy}
                                                >
                                                    <div className="user-plan-option-info">
                                                        <h3>{plan.planName}</h3>

                                                        <p>
                                                            {plan.durationInDays} days subscription
                                                        </p>
                                                    </div>

                                                    <div className="user-plan-option-right">
                                                        <strong>
                                                            {formatPrice(plan.price)}
                                                        </strong>

                                                        <span
                                                            className={`user-plan-radio ${
                                                                isSelected ? "checked" : ""
                                                            }`}
                                                        >
                                                            {isSelected && (
                                                                <i className="bi bi-check"></i>
                                                            )}
                                                        </span>
                                                    </div>
                                                </button>
                                            );
                                        })
                                    )}
                                </div>
                            )}

                            {mode === "RENEW" && (
                                <>
                                    {activeSubscription?.plan ? (
                                        <div className="user-plan-option selected renew-selected">
                                            <div className="user-plan-option-info">
                                                <h3>
                                                    {activeSubscription.plan.planName}
                                                </h3>

                                                <p>
                                                    {activeSubscription.plan.durationInDays} days subscription
                                                </p>
                                            </div>

                                            <div className="user-plan-option-right">
                                                <strong>
                                                    {formatPrice(
                                                        activeSubscription.plan.price
                                                    )}
                                                </strong>

                                                <span className="user-plan-radio checked">
                                                    <i className="bi bi-check"></i>
                                                </span>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="user-plan-error">
                                            No active subscription found. Please use Change Plan.
                                        </div>
                                    )}
                                </>
                            )}

                            {/* Selected plan summary */}
                            {selectedPlan && (
                                <div className="user-plan-summary">
                                    <div>
                                        <span>Selected Plan</span>
                                        <strong>
                                            {selectedPlan.planName}
                                        </strong>
                                    </div>

                                    <div>
                                        <span>Amount to Pay</span>
                                        <strong className="user-plan-total">
                                            {formatPrice(selectedPlan.price)}
                                        </strong>
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>

                {/* Footer */}
                <div className="user-plan-footer">
                    <button
                        type="button"
                        className="user-plan-cancel"
                        onClick={onClose}
                        disabled={busy}
                    >
                        Cancel
                    </button>

                    <button
                        type="button"
                        className="user-plan-pay"
                        onClick={handlePayment}
                        disabled={
                            loading ||
                            busy ||
                            !selectedPlan ||
                            (mode === "RENEW" && !activeSubscription)
                        }
                    >
                        {busy ? (
                            <>
                                <span className="user-plan-button-spinner"></span>
                                Processing...
                            </>
                        ) : (
                            <>
                                Pay Now
                                <i className="bi bi-arrow-right"></i>
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}

export default PlanModal;
