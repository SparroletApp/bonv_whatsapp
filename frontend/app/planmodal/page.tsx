
"use client";

import { useEffect, useState } from "react";
import Swal from "sweetalert2";

import subscriptionService, {
    type SubscriptionResponseDto,
} from "@/app/apiservice/subscriptionservice";

import paymentService, {
    loadRazorpayScript,
    type PaymentOrderDto,
    type PaymentVerifyRequestDto,
} from "@/app/apiservice/paymentservice";

import "./planmodal.css";

interface PlanModalProps {
    open: boolean;
    companyId: number;
    onClose: () => void;
    onChanged?: () => void;
}

function PlanModal({
    open,
    companyId,
    onClose,
    onChanged,
}: PlanModalProps) {
    const [activeSubscription, setActiveSubscription] =
        useState<SubscriptionResponseDto | null>(null);

    const [loading, setLoading] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        if (open && companyId > 0) {
            loadActiveSubscription();
        }
    }, [open, companyId]);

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

    const formatPrice = (
        price: number,
        currency = "INR"
    ) => {
        return new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency,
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
        if (!activeSubscription?.plan) {
            setError("No active subscription found to renew.");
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
                    planId: activeSubscription.plan.id,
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

                        <h2>Renew Your Plan</h2>

                        <p>
                            Continue enjoying your current subscription.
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

                            {activeSubscription?.plan && (
                                <>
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
                                                    activeSubscription.plan.price,
                                                    activeSubscription.currency || "INR"
                                                )}
                                            </strong>

                                            <span className="user-plan-radio checked">
                                                <i className="bi bi-check"></i>
                                            </span>
                                        </div>
                                    </div>

                                    <div className="user-plan-summary">
                                        <div>
                                            <span>Renewal Plan</span>
                                            <strong>
                                                {activeSubscription.plan.planName}
                                            </strong>
                                        </div>

                                        <div>
                                            <span>Amount to Pay</span>
                                            <strong className="user-plan-total">
                                                {formatPrice(
                                                    activeSubscription.plan.price,
                                                    activeSubscription.currency || "INR"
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
                            !activeSubscription?.plan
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
