
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Swal from "sweetalert2";

import Sidebar from "../sidebar/page";
import ProtectedRoute from "../component/ProtectedRoute";

import plansService, {
    type PlanResponseDto,
} from "../apiservice/planservice";

import subscriptionService, {
    type SubscriptionResponseDto,
} from "../apiservice/subscriptionservice";

import paymentService, {
    loadRazorpayScript,
    type PaymentOrderDto,
    type PaymentVerifyRequestDto,
} from "../apiservice/paymentservice";

import "./subscription-luck.css";

type CheckStatus = "CHECKING" | "ACTIVE" | "LOCKED" | "ERROR";
function isTokenValid(token: string | null): boolean {
    if (!token) return false;

    try {
        const parts = token.split(".");

        if (parts.length !== 3) return false;

        const payload = parts[1];

        if (!payload) return false;

        const base64 = payload
            .replace(/-/g, "+")
            .replace(/_/g, "/");

        const decoded = JSON.parse(
            atob(
                base64.padEnd(
                    Math.ceil(base64.length / 4) * 4,
                    "="
                )
            )
        );

        // Backend JWT contains subject and issued-at.
        if (!decoded.sub || !decoded.iat) {
            return false;
        }

        if (typeof decoded.exp === "number") {
            return decoded.exp * 1000 > Date.now();
        }

        return true;

    } catch {
        return false;
    }
}

function clearAuthSession() {
    sessionStorage.clear();
}

export default function LayoutWrapper({
    children,
}: {
    children: React.ReactNode;
}) {
    const pathname = usePathname();
    const router = useRouter();

    // Tracks whether the first protected-page check has completed.
    const initialCheckCompleteRef = useRef(false);

    const [initialCheckComplete, setInitialCheckComplete] =
        useState(false);

    const [role, setRole] = useState("");

    const [status, setStatus] =
        useState<CheckStatus>("CHECKING");

    const [plans, setPlans] =
        useState<PlanResponseDto[]>([]);

    const [selectedPlan, setSelectedPlan] =
        useState<number | null>(null);

    const [error, setError] = useState("");

    const [paymentLoading, setPaymentLoading] =
        useState(false);

    const isPublicLogin =
        pathname === "/" ||
        pathname === "/super-admin/login" ||
        pathname === "/forget-password";

    const hideSidebar = isPublicLogin;

    // LOGOUT
    const handleLogout = useCallback(() => {
        sessionStorage.clear();
        localStorage.clear();

        setRole("");
        setError("");
        setPlans([]);
        setSelectedPlan(null);
        setPaymentLoading(false);
        setStatus("ACTIVE");

        router.replace("/");
    }, [router]);

    // REDIRECT TO LOGIN
    const redirectToLogin = useCallback(() => {
        clearAuthSession();

        setRole("");
        setError("");
        setPlans([]);
        setSelectedPlan(null);
        setStatus("ACTIVE");
        setPaymentLoading(false);

        if (pathname !== "/") {
            router.replace("/");
        }

    }, [pathname, router]);

    // TOKEN VALIDATION
    const validateCurrentToken = useCallback(() => {
        const token =
            sessionStorage.getItem("access_token");

        if (!isTokenValid(token)) {
            redirectToLogin();
            return false;
        }

        return true;

    }, [redirectToLogin]);

    // LOAD SUBSCRIPTION PLANS
    const loadPlans = useCallback(async () => {
        try {
            if (!validateCurrentToken()) return;

            const activePlans =
                await plansService.getActive();

            if (!validateCurrentToken()) return;

            setPlans(activePlans || []);
            setStatus("LOCKED");

        } catch (err: unknown) {

            const apiError = err as {
                response?: {
                    status?: number;
                };
            };

            if (
                apiError?.response?.status === 401 ||
                !isTokenValid(
                    sessionStorage.getItem("access_token")
                )
            ) {
                redirectToLogin();
                return;
            }

            setError(
                "Unable to load subscription plans. Please try again."
            );

            setStatus("ERROR");
        }

    }, [validateCurrentToken, redirectToLogin]);

    // CHECK SUBSCRIPTION
    const checkSubscription = useCallback(async () => {

        if (!validateCurrentToken()) return;

        const currentRole = (
            sessionStorage.getItem("role") || ""
        ).toUpperCase();

        setRole(currentRole);

        if (currentRole === "ADMIN") {
            setStatus("ACTIVE");
            setPlans([]);
            setSelectedPlan(null);
            return;
        }

        if (
            currentRole !== "MANAGER" &&
            currentRole !== "STAFF"
        ) {
            redirectToLogin();
            return;
        }

        const companyId =
            sessionStorage.getItem("companyId");

        if (
            !companyId ||
            !/^[1-9]\d*$/.test(companyId)
        ) {
            redirectToLogin();
            return;
        }

        // IMPORTANT:
        // Only show the full-page loader during the first check.
        // Do not unmount Sidebar during later route changes.
        if (!initialCheckCompleteRef.current) {
            setStatus("CHECKING");
        }

        setError("");

        try {
            const subscription: SubscriptionResponseDto =
                await subscriptionService.getActive(
                    Number(companyId)
                );

            if (!validateCurrentToken()) return;

            if (subscription?.status === "ACTIVE") {
                setStatus("ACTIVE");
                setPlans([]);
                setSelectedPlan(null);
                return;
            }

            await loadPlans();

        } catch (err: unknown) {

            const apiError = err as {
                response?: {
                    status?: number;
                };
            };

            const httpStatus =
                apiError?.response?.status;

            if (
                httpStatus === 401 ||
                !isTokenValid(
                    sessionStorage.getItem("access_token")
                )
            ) {
                redirectToLogin();
                return;
            }

            if (
                httpStatus === 404 ||
                httpStatus === 204
            ) {
                await loadPlans();
                return;
            }

            setError(
                "Unable to verify your subscription. Please try again."
            );

            setStatus("ERROR");
        }

    }, [
        validateCurrentToken,
        redirectToLogin,
        loadPlans,
    ]);

    // SUBSCRIPTION CHECK ON ROUTE CHANGE
    useEffect(() => {

        // Public pages do not need the subscription loading screen.
        if (isPublicLogin) {
            setStatus("ACTIVE");
            return;
        }

        checkSubscription().finally(() => {

            // Mark the first protected-page check as complete.
            // This stays true during future page navigation.
            if (!initialCheckCompleteRef.current) {
                initialCheckCompleteRef.current = true;
                setInitialCheckComplete(true);
            }

        });

    }, [checkSubscription, pathname, isPublicLogin]);

    // AUTOMATIC TOKEN EXPIRY CHECK
    useEffect(() => {

        const checkExpiry = () => {

            const token =
                sessionStorage.getItem("access_token");

            if (!token) return;

            if (!isTokenValid(token)) {
                redirectToLogin();
            }
        };

        checkExpiry();

        const interval = window.setInterval(
            checkExpiry,
            5000
        );

        const handleVisibilityChange = () => {
            if (document.visibilityState === "visible") {
                checkExpiry();
            }
        };

        document.addEventListener(
            "visibilitychange",
            handleVisibilityChange
        );

        return () => {
            window.clearInterval(interval);

            document.removeEventListener(
                "visibilitychange",
                handleVisibilityChange
            );
        };

    }, [redirectToLogin]);

    // VERIFY PAYMENT
    const verifyPayment = async (
        payload: PaymentVerifyRequestDto
    ) => {
        try {

            if (!validateCurrentToken()) return;

            Swal.fire({
                title: "Verifying Payment",
                text: "Please wait while we activate your subscription.",
                allowOutsideClick: false,
                allowEscapeKey: false,
                didOpen: () => {
                    Swal.showLoading();
                },
            });

            const subscription =
                await paymentService.verify(payload);

            if (!validateCurrentToken()) {
                Swal.close();
                return;
            }

            if (subscription?.status === "ACTIVE") {

                setStatus("ACTIVE");
                setSelectedPlan(null);
                setPlans([]);

                Swal.fire({
                    icon: "success",
                    title: "Payment Successful!",
                    text: "Your subscription has been activated successfully.",
                    confirmButtonColor: "#064e45",
                });

            } else {

                Swal.fire({
                    icon: "warning",
                    title: "Payment Received",
                    text: "Payment verification is complete, but your subscription is not yet active. Please contact support.",
                    confirmButtonColor: "#064e45",
                });

                await checkSubscription();
            }

        } catch (err: unknown) {

            const apiError = err as {
                response?: {
                    status?: number;
                    data?: {
                        message?: string;
                    };
                };
                message?: string;
            };

            if (
                apiError?.response?.status === 401 ||
                !isTokenValid(
                    sessionStorage.getItem("access_token")
                )
            ) {
                Swal.close();
                redirectToLogin();
                return;
            }

            Swal.fire({
                icon: "error",
                title: "Payment Verification Failed",
                text:
                    apiError?.response?.data?.message ||
                    apiError?.message ||
                    "Unable to verify your payment. Please contact support.",
                confirmButtonColor: "#064e45",
            });

        } finally {
            setPaymentLoading(false);
        }
    };

    // HANDLE PAYMENT
    const handlePayment = async () => {

        if (!validateCurrentToken()) return;

        const companyId = Number(
            sessionStorage.getItem("companyId")
        );

        if (!companyId || !selectedPlan) {
            Swal.fire({
                icon: "warning",
                title: "Select a Plan",
                text: "Please select a subscription plan before proceeding.",
                confirmButtonColor: "#064e45",
            });

            return;
        }

        try {

            setPaymentLoading(true);
            setError("");

            const scriptLoaded =
                await loadRazorpayScript();

            if (!validateCurrentToken()) return;

            if (!scriptLoaded) {
                throw new Error(
                    "Unable to load Razorpay. Please check your internet connection."
                );
            }

            const order: PaymentOrderDto =
                await paymentService.createOrder({
                    companyId,
                    planId: selectedPlan,
                });

            if (!validateCurrentToken()) return;

            if (
                !order?.razorpayOrderId ||
                !order?.razorpayKeyId
            ) {
                throw new Error(
                    "Invalid payment order received from the server."
                );
            }

            paymentService.openCheckout(order, {

                onSuccess: async (payload) => {
                    await verifyPayment(payload);
                },

                onDismiss: () => {
                    setPaymentLoading(false);
                },

                onFailed: (message) => {

                    setPaymentLoading(false);

                    Swal.fire({
                        icon: "error",
                        title: "Payment Failed",
                        text: message,
                        confirmButtonColor: "#064e45",
                    });
                },
            });

        } catch (err: unknown) {

            const apiError = err as {
                response?: {
                    status?: number;
                    data?: {
                        message?: string;
                    };
                };
                message?: string;
            };

            if (
                apiError?.response?.status === 401 ||
                !isTokenValid(
                    sessionStorage.getItem("access_token")
                )
            ) {
                redirectToLogin();
                return;
            }

            setPaymentLoading(false);

            Swal.fire({
                icon: "error",
                title: "Unable to Start Payment",
                text:
                    apiError?.response?.data?.message ||
                    apiError?.message ||
                    "Something went wrong while creating your payment order.",
                confirmButtonColor: "#064e45",
            });
        }
    };

    const shouldCheck =
        role === "MANAGER" ||
        role === "STAFF";

    // SHOW LOADER ONLY FOR THE FIRST PROTECTED-PAGE CHECK
    if (
        !initialCheckComplete &&
        !isPublicLogin
    ) {
        return (
            <div className="subscription-loading">
                <div className="subscription-spinner" />
                <h3>Checking your subscription</h3>
                <p>Please wait...</p>
            </div>
        );
    }

    return (
        <ProtectedRoute>

            <div
                className={`app-layout ${
                    hideSidebar ? "no-sidebar" : ""
                }`}
            >

                {!hideSidebar && <Sidebar />}

                <main className="main-content">
                    {children}
                </main>

                {shouldCheck && status !== "ACTIVE" && (

                    <div className="subscription-lock-overlay">

                        <div className="subscription-lock-content">

                            <div className="subscription-lock-icon">
                                <i className="bi bi-gem" />
                            </div>

                            <h1>Choose Your Subscription</h1>

                            <p className="subscription-lock-description">
                                Your company doesn't have an active subscription.
                                Choose a plan to unlock all Bonv features.
                            </p>

                            {status === "ERROR" && (
                                <div className="subscription-error">

                                    <i className="bi bi-exclamation-circle" />

                                    <span>{error}</span>

                                    <div className="subscription-error-actions">

                                        <button
                                            type="button"
                                            onClick={checkSubscription}
                                        >
                                            <i className="bi bi-arrow-clockwise" />
                                            Retry
                                        </button>

                                        <button
                                            type="button"
                                            className="subscription-logout-button"
                                            onClick={handleLogout}
                                        >
                                            <i className="bi bi-box-arrow-right" />
                                            Logout
                                        </button>

                                    </div>
                                </div>
                            )}

                            {status === "LOCKED" && (

                                <>

                                    {plans.length === 0 ? (

                                        <div className="subscription-no-plans">
                                            No active subscription plans are
                                            currently available. Please contact
                                            your administrator.
                                        </div>

                                    ) : (

                                        <>

                                            <div className="subscription-plans-grid">

                                                {plans.map((plan) => (

                                                    <div
                                                        key={plan.id}
                                                        className={`subscription-plan-card ${
                                                            selectedPlan === plan.id
                                                                ? "selected"
                                                                : ""
                                                        }`}
                                                        onClick={() => {
                                                            if (!paymentLoading) {
                                                                setSelectedPlan(plan.id);
                                                            }
                                                        }}
                                                    >

                                                        <div className="subscription-plan-header">

                                                            <h3>
                                                                {plan.planName}
                                                            </h3>

                                                            {selectedPlan === plan.id && (
                                                                <i className="bi bi-check-circle-fill" />
                                                            )}

                                                        </div>

                                                        <div className="subscription-price">
                                                            ₹
                                                            {Number(
                                                                plan.price
                                                            ).toLocaleString("en-IN")}
                                                        </div>

                                                        <p className="subscription-duration">
                                                            Valid for{" "}
                                                            {plan.durationInDays} days
                                                        </p>

                                                        <div className="subscription-features">

                                                            {plan.features?.map(
                                                                (feature, index) => (

                                                                    <div key={index}>
                                                                        <i className="bi bi-check-circle-fill" />
                                                                        {feature}
                                                                    </div>

                                                                )
                                                            )}

                                                        </div>

                                                        <button
                                                            type="button"
                                                            className="subscription-select-button"
                                                            disabled={paymentLoading}
                                                            onClick={(event) => {
                                                                event.stopPropagation();
                                                                setSelectedPlan(plan.id);
                                                            }}
                                                        >
                                                            {selectedPlan === plan.id
                                                                ? "Selected"
                                                                : "Select Plan"}
                                                        </button>

                                                    </div>

                                                ))}

                                            </div>

                                            {selectedPlan !== null && (

                                                <div className="subscription-payment-section">

                                                    <div className="subscription-selected-info">

                                                        <i className="bi bi-check-circle-fill" />

                                                        <span>
                                                            {
                                                                plans.find(
                                                                    (p) =>
                                                                        p.id === selectedPlan
                                                                )?.planName
                                                            }{" "}
                                                            selected
                                                        </span>

                                                    </div>

                                                    <button
                                                        type="button"
                                                        className="subscription-pay-button"
                                                        onClick={handlePayment}
                                                        disabled={paymentLoading}
                                                    >

                                                        {paymentLoading ? (

                                                            <>
                                                                <span className="payment-spinner" />
                                                                Processing...
                                                            </>

                                                        ) : (

                                                            <>

                                                                <i className="bi bi-lock-fill" />

                                                                Proceed to Payment — ₹
                                                                {Number(
                                                                    plans.find(
                                                                        (p) =>
                                                                            p.id === selectedPlan
                                                                    )?.price || 0
                                                                ).toLocaleString("en-IN")}

                                                            </>

                                                        )}

                                                    </button>

                                                    <p className="subscription-secure-text">
                                                        <i className="bi bi-shield-check" />
                                                        Secure payment powered by Razorpay
                                                    </p>

                                                </div>

                                            )}

                                        </>

                                    )}

                                </>

                            )}

                            <div className="subscription-lock-footer">
                                <i className="bi bi-shield-check" />
                                Secure subscription management
                            </div>

                        </div>

                    </div>

                )}

            </div>

        </ProtectedRoute>
    );
}
