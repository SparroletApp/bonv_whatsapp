
"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Sidebar from "../sidebar/page";
import ProtectedRoute from "../component/ProtectedRoute";

import plansService, {
    type PlanResponseDto,
} from "../apiservice/planservice";

import subscriptionService, {
    type SubscriptionResponseDto,
} from "../apiservice/subscriptionservice";

import "./subscription-lock.css";

type CheckStatus = "CHECKING" | "ACTIVE" | "LOCKED" | "ERROR";

export default function LayoutWrapper({
    children,
}: {
    children: React.ReactNode;
}) {
    const pathname = usePathname();

    const [role, setRole] = useState("");
    const [status, setStatus] = useState<CheckStatus>("CHECKING");
    const [plans, setPlans] = useState<PlanResponseDto[]>([]);
    const [selectedPlan, setSelectedPlan] = useState<number | null>(null);
    const [error, setError] = useState("");

    const hideSidebar =
        pathname === "/" ||
        pathname === "/super-admin/login" ||
        pathname === "/forget-password";

    const checkSubscription = useCallback(async () => {
        const currentRole = (
            sessionStorage.getItem("role") || ""
        ).toUpperCase();

        setRole(currentRole);

        // Super Admin does not need a subscription.
        if (currentRole === "ADMIN") {
            setStatus("ACTIVE");
            return;
        }

        // Only company users need subscription validation.
        if (currentRole !== "MANAGER" && currentRole !== "STAFF") {
            setStatus("ACTIVE");
            return;
        }

        const companyId = sessionStorage.getItem("companyId");

        if (!companyId || !Number.isInteger(Number(companyId)) || Number(companyId) <= 0) {
            setError("Company information is missing. Please login again.");
            setStatus("ERROR");
            return;
        }

        setStatus("CHECKING");
        setError("");

        try {
            const subscription: SubscriptionResponseDto =
                await subscriptionService.getActive(Number(companyId));

            if (
                subscription &&
                subscription.status === "ACTIVE"
            ) {
                setStatus("ACTIVE");
                setPlans([]);
                return;
            }

            // No active subscription.
            await loadPlans();
        } catch (err: unknown) {
            const apiError = err as {
                response?: {
                    status?: number;
                };
            };

            const httpStatus = apiError?.response?.status;

            if (httpStatus === 404 || httpStatus === 204) {
                await loadPlans();
                return;
            }

            setError(
                "Unable to verify your subscription. Please try again."
            );
            setStatus("ERROR");
        }
    }, []);

    const loadPlans = async () => {
        try {
            const activePlans = await plansService.getActive();

            setPlans(activePlans || []);
            setStatus("LOCKED");
        } catch {
            setError("Unable to load subscription plans. Please try again.");
            setStatus("ERROR");
        }
    };

    useEffect(() => {
        checkSubscription();
    }, [checkSubscription]);

    // Don't expose the application before subscription validation.
    const shouldCheck =
        role === "MANAGER" || role === "STAFF";

    if (shouldCheck && status === "CHECKING") {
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
            <div className={`app-layout ${hideSidebar ? "no-sidebar" : ""}`}>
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

                            <h1>
                                Choose Your Subscription
                            </h1>

                            <p className="subscription-lock-description">
                                Your company doesn't have an active subscription.
                                Choose a plan to unlock all Bonv features.
                            </p>

                            {status === "ERROR" && (
                                <div className="subscription-error">
                                    <i className="bi bi-exclamation-circle" />
                                    {error}
                                    <button
                                        type="button"
                                        onClick={checkSubscription}
                                    >
                                        Retry
                                    </button>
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
                                        <div className="subscription-plans-grid">
                                            {plans.map((plan) => (
                                                <div
                                                    key={plan.id}
                                                    className={`subscription-plan-card ${
                                                        selectedPlan === plan.id
                                                            ? "selected"
                                                            : ""
                                                    }`}
                                                    onClick={() =>
                                                        setSelectedPlan(plan.id)
                                                    }
                                                >
                                                    <div className="subscription-plan-header">
                                                        <h3>{plan.planName}</h3>

                                                        {selectedPlan === plan.id && (
                                                            <i className="bi bi-check-circle-fill" />
                                                        )}
                                                    </div>

                                                    <div className="subscription-price">
                                                        ₹{Number(plan.price).toLocaleString("en-IN")}
                                                    </div>

                                                    <p className="subscription-duration">
                                                        Valid for {plan.durationInDays} days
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
