
"use client";

import { useEffect, useState } from "react";
import Swal from "sweetalert2";

import subscriptionService, {
    type SubscriptionResponseDto,
} from "@/app/apiservice/subscriptionservice";

import type { PlanResponseDto } from "@/app/apiservice/planservice";

import paymentService, {
    loadRazorpayScript,
    type PaymentOrderDto,
    type PaymentVerifyRequestDto,
} from "@/app/apiservice/paymentservice";

import "./planmodal.css";

interface PlanModalProps {
    open: boolean;
    companyId: number;
    selectedPlan?: PlanResponseDto | null;
    onClose: () => void;
    onChanged?: () => void;
}

function PlanModal({
    open,
    companyId,
    selectedPlan = null,
    onClose,
    onChanged,
}: PlanModalProps) {
    const [activeSubscription, setActiveSubscription] =
        useState<SubscriptionResponseDto | null>(null);

    const [loading, setLoading] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const isChangingPlan = !!selectedPlan;

    useEffect(() => {
        if (!open) return;

        if (!companyId || companyId <= 0) {
            setError("Company information is missing. Please login again.");
            return;
        }

        // When changing plans, use the selected plan directly.
        if (selectedPlan) {
            setActiveSubscription(null);
            setLoading(false);
            setError("");
            return;
        }

        // When renewing, load the current active subscription.
        const loadActiveSubscription = async () => {
            setLoading(true);
            setError("");
            setActiveSubscription(null);

            try {
                const subscription =
                    await subscriptionService.getActive(companyId);

                if (!subscription?.plan) {
                    setError("No active subscription found to renew.");
                    return;
                }

                setActiveSubscription(subscription);
            } catch (err: any) {
                setError(
                    err?.response?.data?.message ||
                    err?.response?.data?.error ||
                    err?.message ||
                    "Unable to load your active subscription."
                );
            } finally {
                setLoading(false);
            }
        };

        loadActiveSubscription();
    }, [open, companyId, selectedPlan]);

    const paymentPlan = selectedPlan || activeSubscription?.plan || null;

    const currency = selectedPlan
        ? "INR"
        : activeSubscription?.currency || "INR";

    const formatPrice = (
        price: number,
        currencyCode = "INR"
    ) => {
        return new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: currencyCode,
            maximumFractionDigits: 2,
        }).format(price || 0);
    };

    const getErrorMessage = (
        err: any,
        fallback: string
    ) => {
        return (
            err?.response?.data?.message ||
            err?.response?.data?.error ||
            err?.message ||
            fallback
        );
    };

    const handlePayment = async () => {
        if (!paymentPlan) {
            setError(
                isChangingPlan
                    ? "Please select a plan."
                    : "No active subscription found to renew."
            );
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

            // Important:
            // Renewal sends the active plan ID.
            // Change Plan sends the newly selected plan ID.
            const order: PaymentOrderDto =
                await paymentService.createOrder({
                    companyId,
                    planId: paymentPlan.id,
                });

            if (!order?.razorpayOrderId || !order?.razorpayKeyId) {
                throw new Error(
                    "Invalid payment order received from the server."
                );
            }

            paymentService.openCheckout(order, {
                onSuccess: async (
                    payload: PaymentVerifyRequestDto
                ) => {
                    try {
                        const result =
                            await paymentService.verify(payload);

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
                    setError(
                        message || "Payment failed. Please try again."
                    );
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
                <div className="user-plan-header">
                    <div>
                        <span className="user-plan-eyebrow">
                            SUBSCRIPTION
                        </span>

                        <h2>
                            {isChangingPlan
                                ? "Change Your Plan"
                                : "Renew Your Plan"}
                        </h2>

                        <p>
                            {isChangingPlan
                                ? "Review your selected plan and continue to payment."
                                : "Continue enjoying your current subscription."}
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

                <div className="user-plan-body">
                    {loading ? (
                        <div className="user-plan-loading">
                            <div className="user-plan-spinner"></div>
                            <p>Loading your subscription...</p>
                        </div>
                    ) : (
                        <>
                            {error && (
                                <div className="user-plan-error">
                                    <i className="bi bi-exclamation-circle"></i>
                                    {error}
                                </div>
                            )}

                            {paymentPlan && (
                                <>
                                    <div className="user-plan-option selected renew-selected">
                                        <div className="user-plan-option-info">
                                            <h3>{paymentPlan.planName}</h3>

                                            <p>
                                                {paymentPlan.durationInDays} days subscription
                                            </p>
                                        </div>

                                        <div className="user-plan-option-right">
                                            <strong>
                                                {formatPrice(
                                                    paymentPlan.price,
                                                    currency
                                                )}
                                            </strong>

                                            <span className="user-plan-radio checked">
                                                <i className="bi bi-check"></i>
                                            </span>
                                        </div>
                                    </div>

                                    <div className="user-plan-summary">
                                        <div>
                                            <span>
                                                {isChangingPlan
                                                    ? "Selected Plan"
                                                    : "Renewal Plan"}
                                            </span>

                                            <strong>
                                                {paymentPlan.planName}
                                            </strong>
                                        </div>

                                        <div>
                                            <span>Duration</span>
                                            <strong>
                                                {paymentPlan.durationInDays} days
                                            </strong>
                                        </div>

                                        <div>
                                            <span>Amount to Pay</span>
                                            <strong className="user-plan-total">
                                                {formatPrice(
                                                    paymentPlan.price,
                                                    currency
                                                )}
                                            </strong>
                                        </div>
                                    </div>
                                </>
                            )}
                        </>
                    )}
                </div>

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
                            !paymentPlan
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
