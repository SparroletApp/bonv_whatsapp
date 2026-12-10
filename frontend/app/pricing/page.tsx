
"use client";

import "./pricing.css";

import { useCallback, useEffect, useState } from "react";
import Swal from "sweetalert2";

import plansService, {
    PlanResponseDto,
} from "@/app/apiservice/planservice";

import subscriptionService, {
    SubscriptionResponseDto,
} from "@/app/apiservice/subscriptionservice";

import PlanModal from "../planmodal/page";

function Pricing() {
    const [companyId, setCompanyId] = useState(0);

    const [plans, setPlans] = useState<PlanResponseDto[]>([]);

    const [activeSubscription, setActiveSubscription] =
        useState<SubscriptionResponseDto | null>(null);

    const [upcomingSubscription, setUpcomingSubscription] =
        useState<SubscriptionResponseDto | null>(null);

    const [selectedPlan, setSelectedPlan] =
        useState<PlanResponseDto | null>(null);

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const [showPlanModal, setShowPlanModal] = useState(false);

    const loadPricing = useCallback(async () => {
        try {
            setRefreshing(true);

            const storedCompanyId = Number(
                sessionStorage.getItem("companyId")
            );

            if (
                !storedCompanyId ||
                !Number.isFinite(storedCompanyId) ||
                storedCompanyId <= 0
            ) {
                setCompanyId(0);
                return;
            }

            setCompanyId(storedCompanyId);

            const [plansResult, subscriptionsResult] =
                await Promise.allSettled([
                    plansService.getActive(),
                    subscriptionService.getByCompany(storedCompanyId),
                ]);

            if (plansResult.status === "fulfilled") {
                setPlans(plansResult.value || []);
            } else {
                console.error("Plans loading error:", plansResult.reason);
                setPlans([]);
            }

            if (subscriptionsResult.status === "fulfilled") {
                const subscriptionList =
                    subscriptionsResult.value || [];

                const active = subscriptionList
                    .filter((item) => item.status === "ACTIVE")
                    .sort(
                        (a, b) =>
                            new Date(b.endDate).getTime() -
                            new Date(a.endDate).getTime()
                    )[0] || null;

                const upcoming = subscriptionList
                    .filter(
                        (item) =>
                            item.status === "UPCOMING" &&
                            new Date(item.endDate).getTime() > Date.now()
                    )
                    .sort(
                        (a, b) =>
                            new Date(a.startDate).getTime() -
                            new Date(b.startDate).getTime()
                    )[0] || null;

                setActiveSubscription(active);
                setUpcomingSubscription(upcoming);
            } else {
                console.error(
                    "Subscriptions loading error:",
                    subscriptionsResult.reason
                );

                setActiveSubscription(null);
                setUpcomingSubscription(null);
            }
        } catch (error) {
            console.error("Pricing loading error:", error);

            Swal.fire(
                "Unable to Load Pricing",
                "Something went wrong while loading your subscription details.",
                "error"
            );
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        loadPricing();
    }, [loadPricing]);

    const formatLimit = (limit: number) => {
        return limit === -1
            ? "Unlimited"
            : limit.toLocaleString("en-IN");
    };

    const formatDate = (date?: string | null) => {
        if (!date) return "-";

        return new Date(date).toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
        });
    };

    const formatPrice = (
        price: number,
        currency?: string | null
    ) => {
        return new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: currency || "INR",
            maximumFractionDigits: 2,
        }).format(price || 0);
    };

    const getRemainingDays = (endDate: string) => {
        const remaining =
            new Date(endDate).getTime() - Date.now();

        return Math.max(
            0,
            Math.ceil(remaining / (1000 * 60 * 60 * 24))
        );
    };

    const scrollToPlans = () => {
        document.querySelector(".pricing-plans-section")?.scrollIntoView({
            behavior: "smooth",
            block: "start",
        });
    };

    // RENEW EXISTING SUBSCRIPTION
    const openRenewModal = () => {
        if (!companyId) {
            Swal.fire(
                "Company Not Found",
                "Please login again to manage your subscription.",
                "error"
            );
            return;
        }

        if (!activeSubscription) {
            Swal.fire(
                "No Active Subscription",
                "You do not have an active subscription to renew.",
                "info"
            );
            return;
        }

        setSelectedPlan(null);
        setShowPlanModal(true);
    };

    // SELECT A DIFFERENT PLAN
    const selectPlan = (plan: PlanResponseDto) => {
        if (!companyId) {
            Swal.fire(
                "Company Not Found",
                "Please login again to manage your subscription.",
                "error"
            );
            return;
        }

        setShowPlanModal(false);
        setSelectedPlan(plan);
    };

    // CLOSE PLAN SELECTION
    const closeSelectedPlan = () => {
        setSelectedPlan(null);
    };

    if (loading) {
        return (
            <div className="pricing-loading">
                <div className="pricing-spinner"></div>
                <p>Loading your subscription...</p>
            </div>
        );
    }

    if (!companyId) {
        return (
            <div className="pricing-page">
                <div className="pricing-empty-state">
                    <i className="bi bi-exclamation-circle"></i>
                    <h2>Company Not Found</h2>
                    <p>Please login again to view your pricing details.</p>
                </div>
            </div>
        );
    }

    return (
        <div className="pricing-page">

            {/* HEADER */}

            <div className="pricing-header">
                <div>
                    <span className="pricing-eyebrow">
                        SUBSCRIPTION MANAGEMENT
                    </span>

                    <h1>Plans & Pricing</h1>

                    <p>
                        Manage your subscription, renew your plan, or
                        explore plans that fit your business.
                    </p>
                </div>

                <button
                    className="pricing-refresh-btn"
                    onClick={loadPricing}
                    disabled={refreshing}
                    type="button"
                >
                    <i className={`bi bi-arrow-clockwise ${refreshing ? "pricing-spin" : ""
                        }`}></i>
                    Refresh
                </button>
            </div>

            {/* SUBSCRIPTION CARDS */}

            <div className="pricing-subscription-grid">

                <div className="pricing-current-card">

                    <div className="pricing-card-top">
                        <div className="pricing-icon current-icon">
                            <i className="bi bi-patch-check-fill"></i>
                        </div>

                        <span className="pricing-status active-badge">
                            <span></span>
                            ACTIVE PLAN
                        </span>
                    </div>

                    <div className="pricing-current-content">

                        <span className="pricing-small-label">
                            YOUR CURRENT SUBSCRIPTION
                        </span>

                        <h2>
                            {activeSubscription?.plan?.planName ||
                                "No Active Plan"}
                        </h2>

                        {activeSubscription ? (
                            <>
                                <div className="pricing-current-price">
                                    {formatPrice(
                                        activeSubscription.pricePaid,
                                        activeSubscription.currency
                                    )}
                                    <span> / subscription</span>
                                </div>

                                <div className="pricing-current-details">
                                    <div>
                                        <span>Started on</span>
                                        <strong>
                                            {formatDate(activeSubscription.startDate)}
                                        </strong>
                                    </div>

                                    <div>
                                        <span>Expires on</span>
                                        <strong>
                                            {formatDate(activeSubscription.endDate)}
                                        </strong>
                                    </div>

                                    <div>
                                        <span>Remaining validity</span>
                                        <strong className="pricing-days">
                                            {getRemainingDays(
                                                activeSubscription.endDate
                                            )} days
                                        </strong>
                                    </div>
                                </div>

                                <div className="pricing-current-actions">

                                    <button
                                        type="button"
                                        className="pricing-renew-btn"
                                        onClick={openRenewModal}
                                    >
                                        <i className="bi bi-arrow-repeat"></i>
                                        Renew Plan
                                    </button>

                                    <button
                                        type="button"
                                        className="pricing-change-btn"
                                        onClick={scrollToPlans}
                                    >
                                        <i className="bi bi-arrow-left-right"></i>
                                        Change Plan
                                    </button>

                                </div>
                            </>
                        ) : (
                            <>
                                <p className="pricing-no-plan">
                                    You don't currently have an active
                                    subscription. Choose a plan below.
                                </p>

                                <button
                                    type="button"
                                    className="pricing-renew-btn"
                                    onClick={scrollToPlans}
                                >
                                    Explore Plans
                                    <i className="bi bi-arrow-right"></i>
                                </button>
                            </>
                        )}
                    </div>
                </div>

                {/* UPCOMING SUBSCRIPTION */}

                <div className={`pricing-upcoming-card ${!upcomingSubscription ? "no-upcoming" : ""
                    }`}>

                    <div className="pricing-card-top">
                        <div className="pricing-icon upcoming-icon">
                            <i className="bi bi-calendar2-plus"></i>
                        </div>

                        {upcomingSubscription && (
                            <span className="pricing-status upcoming-badge">
                                <span></span>
                                UPCOMING
                            </span>
                        )}
                    </div>

                    {upcomingSubscription ? (
                        <div className="pricing-upcoming-content">

                            <span className="pricing-small-label">
                                YOUR NEXT SUBSCRIPTION
                            </span>

                            <h2>
                                {upcomingSubscription.plan?.planName}
                            </h2>

                            <div className="pricing-upcoming-price">
                                {formatPrice(
                                    upcomingSubscription.pricePaid,
                                    upcomingSubscription.currency
                                )}
                            </div>

                            <div className="pricing-upcoming-details">
                                <div>
                                    <span>Activation date</span>
                                    <strong>
                                        {formatDate(upcomingSubscription.startDate)}
                                    </strong>
                                </div>

                                <div>
                                    <span>Expiry date</span>
                                    <strong>
                                        {formatDate(upcomingSubscription.endDate)}
                                    </strong>
                                </div>
                            </div>

                            <div className="pricing-upcoming-note">
                                <i className="bi bi-info-circle-fill"></i>
                                This plan will become active after your
                                current subscription ends.
                            </div>
                        </div>
                    ) : (
                        <div className="pricing-no-upcoming">

                            <div className="pricing-empty-icon">
                                <i className="bi bi-calendar-check"></i>
                            </div>

                            <h3>No Upcoming Plan</h3>

                            <p>
                                You don't have a scheduled subscription.
                                Your next plan will appear here once purchased.
                            </p>

                            <span className="pricing-empty-label">
                                YOUR NEXT PLAN WILL APPEAR HERE
                            </span>
                        </div>
                    )}
                </div>
            </div>

            {/* AVAILABLE PLANS */}

            <section className="pricing-plans-section">

                <div className="pricing-section-heading">
                    <div>
                        <span className="pricing-eyebrow">
                            FIND YOUR PERFECT PLAN
                        </span>

                        <h2>Available Plans</h2>

                        <p>
                            Explore our plans and choose the right one
                            for your business.
                        </p>
                    </div>
                </div>

                {plans.length === 0 ? (
                    <div className="pricing-empty-state">
                        <i className="bi bi-box-seam"></i>
                        <h3>No Plans Available</h3>
                        <p>There are currently no active pricing plans.</p>
                    </div>
                ) : (
                    <div className="pricing-plans-grid">

                        {plans.map((plan) => {

                            const isCurrent =
                                activeSubscription?.plan?.id === plan.id;

                            const isUpcoming =
                                upcomingSubscription?.plan?.id === plan.id;

                            return (
                                <div
                                    className={`pricing-plan-card ${isCurrent ? "selected-plan-card" : ""
                                        }`}
                                    key={plan.id}
                                >

                                    {isCurrent && (
                                        <span className="pricing-plan-ribbon">
                                            CURRENT PLAN
                                        </span>
                                    )}

                                    {isUpcoming && (
                                        <span className="pricing-plan-ribbon upcoming-ribbon">
                                            UPCOMING PLAN
                                        </span>
                                    )}

                                    <div className="pricing-plan-heading">

                                        <div className="pricing-plan-icon">
                                            <i className="bi bi-box-seam"></i>
                                        </div>

                                        <h3>{plan.planName}</h3>

                                        <p>
                                            Everything you need to grow your business.
                                        </p>
                                    </div>

                                    <div className="pricing-plan-price">
                                        <strong>
                                            {formatPrice(plan.price)}
                                        </strong>

                                        <span>
                                            / {plan.durationInDays} days
                                        </span>
                                    </div>

                                    <div className="pricing-plan-divider"></div>

                                    <div className="pricing-plan-limits">
                                        <h4>Plan includes</h4>

                                        <div>
                                            <i className="bi bi-people"></i>
                                            <span>Users</span>
                                            <strong>{formatLimit(plan.userLimit)}</strong>
                                        </div>

                                        <div>
                                            <i className="bi bi-person-lines-fill"></i>
                                            <span>Contacts</span>
                                            <strong>{formatLimit(plan.contactLimit)}</strong>
                                        </div>

                                        <div>
                                            <i className="bi bi-tags"></i>
                                            <span>Tags</span>
                                            <strong>{formatLimit(plan.tagLimit)}</strong>
                                        </div>

                                        <div>
                                            <i className="bi bi-diagram-3"></i>
                                            <span>Bot Flows</span>
                                            <strong>{formatLimit(plan.botFlowLimit)}</strong>
                                        </div>

                                        <div>
                                            <i className="bi bi-megaphone"></i>
                                            <span>Campaigns</span>
                                            <strong>{formatLimit(plan.campaignLimit)}</strong>
                                        </div>
                                    </div>

                                    {plan.features?.length > 0 && (
                                        <div className="pricing-features">
                                            <h4>Features</h4>

                                            {plan.features.map((feature, index) => (
                                                <div key={index}>
                                                    <i className="bi bi-check-circle-fill"></i>
                                                    <span>{feature}</span>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    <button
                                        type="button"
                                        className={`pricing-plan-action ${isCurrent ? "current-plan-action" : ""
                                            }`}
                                        onClick={() => {
                                            if (isCurrent) {
                                                openRenewModal();
                                            } else if (isUpcoming) {
                                                Swal.fire(
                                                    "Upcoming Plan",
                                                    "This plan is already scheduled for your account.",
                                                    "info"
                                                );
                                            } else {
                                                selectPlan(plan);
                                            }
                                        }}
                                    >
                                        {isCurrent
                                            ? "Renew Current Plan"
                                            : isUpcoming
                                                ? "Upcoming Plan"
                                                : "Choose This Plan"}

                                        <i className="bi bi-arrow-right"></i>
                                    </button>

                                </div>
                            );
                        })}
                    </div>
                )}
            </section>

            {/* SELECTED PLAN PAYMENT SUMMARY */}

            {selectedPlan && (
                <div className="pricing-payment-overlay">

                    <div className="pricing-payment-modal">

                        <button
                            type="button"
                            className="pricing-payment-close"
                            onClick={closeSelectedPlan}
                        >
                            <i className="bi bi-x-lg"></i>
                        </button>

                        <span className="pricing-eyebrow">
                            SUBSCRIPTION PURCHASE
                        </span>

                        <h2>{selectedPlan.planName}</h2>

                        <p>
                            {selectedPlan.durationInDays} days subscription
                        </p>

                        <div className="pricing-payment-divider"></div>

                        <div className="pricing-payment-row">
                            <span>Selected Plan</span>
                            <strong>{selectedPlan.planName}</strong>
                        </div>

                        <div className="pricing-payment-row">
                            <span>Duration</span>
                            <strong>
                                {selectedPlan.durationInDays} days
                            </strong>
                        </div>

                        <div className="pricing-payment-total">
                            <span>Amount to Pay</span>
                            <strong>
                                {formatPrice(selectedPlan.price)}
                            </strong>
                        </div>

                        <button
                            type="button"
                            className="pricing-payment-pay-btn"
                            onClick={() => {
                                Swal.fire(
                                    "Payment Integration Required",
                                    "Connect this selected plan to your subscription payment API before accepting payment.",
                                    "info"
                                );
                            }}
                        >
                            <i className="bi bi-lock-fill"></i>
                            Continue to Payment
                        </button>

                        <button
                            type="button"
                            className="pricing-payment-cancel-btn"
                            onClick={closeSelectedPlan}
                        >
                            Cancel
                        </button>

                    </div>
                </div>
            )}


            {(showPlanModal || !!selectedPlan) && (
                <PlanModal
                    open={true}
                    companyId={companyId}
                    selectedPlan={selectedPlan}
                    onClose={() => {
                        setShowPlanModal(false);
                        setSelectedPlan(null);
                    }}
                    onChanged={async () => {
                        setShowPlanModal(false);
                        setSelectedPlan(null);
                        await loadPricing();
                    }}
                />
            )}

        </div>
    );
}

export default Pricing;
