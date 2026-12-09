"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Swal from "sweetalert2";

import subscriptionService, {
    SubscriptionResponseDto,
} from "@/app/apiservice/subscriptionservice";
import planService from "@/app/apiservice/planservice"; // ASSUMED path

import "./subscription.css";

function CompanySubcription() {

    const router = useRouter();

    const [companyId, setCompanyId] = useState<number | null>(null);
    const [subscriptions, setSubscriptions] = useState<SubscriptionResponseDto[]>([]);
    const [loading, setLoading] = useState(true);
    const [actionLoading, setActionLoading] = useState<number | null>(null);

    const handleEdit = (subscription: SubscriptionResponseDto) => {
        router.push(`/super-admin/companies/subscription/edit/${subscription.id}`);
    };

    const fetchSubscriptions = useCallback(async (id: number) => {
        try {
            setLoading(true);

            const response = await subscriptionService.getByCompany(id);

            setSubscriptions(Array.isArray(response) ? response : []);

        } catch (error: any) {
            console.error("Failed to fetch subscriptions:", error);

            Swal.fire({
                icon: "error",
                title: "Unable to load subscriptions",
                text:
                    error?.response?.data?.message ||
                    error?.message ||
                    "Please try again."
            });

        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const storedId = localStorage.getItem("subscribed_company_id");

        if (!storedId || !Number.isInteger(Number(storedId)) || Number(storedId) <= 0) {
            setLoading(false);

            Swal.fire({
                icon: "warning",
                title: "Company not selected",
                text: "Please select a company first.",
                confirmButtonText: "Go to Companies"
            }).then(() => {
                router.push("/super-admin/companies");
            });

            return;
        }

        const id = Number(storedId);

        setCompanyId(id);
        fetchSubscriptions(id);

    }, [fetchSubscriptions, router]);

    const handleActivate = async (subscription: SubscriptionResponseDto) => {

        const result = await Swal.fire({
            title: "Activate Subscription?",
            text: `Activate subscription #${subscription.id} without Razorpay payment?`,
            icon: "question",
            showCancelButton: true,
            confirmButtonText: "Yes, activate",
            cancelButtonText: "Cancel",
            confirmButtonColor: "#064e45",
            cancelButtonColor: "#6c757d",
            reverseButtons: true
        });

        if (!result.isConfirmed) return;

        try {
            setActionLoading(subscription.id);

            const response =
                await subscriptionService.activateByAdmin(subscription.id);

            setSubscriptions(prev =>
                prev.map(item =>
                    item.id === subscription.id ? response : item
                )
            );

            await Swal.fire({
                icon: "success",
                title: "Subscription Activated",
                text: "Subscription activated successfully without payment.",
                confirmButtonColor: "#064e45"
            });

        } catch (error: any) {
            console.error("Activation failed:", error);

            Swal.fire({
                icon: "error",
                title: "Activation Failed",
                text:
                    error?.response?.data?.message ||
                    error?.message ||
                    "Unable to activate subscription."
            });

        } finally {
            setActionLoading(null);
        }
    };

    const handleCancel = async (subscription: SubscriptionResponseDto) => {

        const result = await Swal.fire({
            title: "Cancel Subscription?",
            text: `Are you sure you want to cancel subscription #${subscription.id}?`,
            icon: "warning",
            showCancelButton: true,
            confirmButtonText: "Yes, cancel",
            cancelButtonText: "Keep Subscription",
            confirmButtonColor: "#dc3545",
            cancelButtonColor: "#6c757d",
            reverseButtons: true
        });

        if (!result.isConfirmed) return;

        try {
            setActionLoading(subscription.id);

            const response =
                await subscriptionService.cancel(subscription.id);

            setSubscriptions(prev =>
                prev.map(item =>
                    item.id === subscription.id ? response : item
                )
            );

            Swal.fire({
                toast: true,
                position: "top-end",
                icon: "success",
                title: "Subscription cancelled",
                showConfirmButton: false,
                timer: 2000
            });

        } catch (error: any) {
            console.error("Cancellation failed:", error);

            Swal.fire({
                icon: "error",
                title: "Cancellation Failed",
                text:
                    error?.response?.data?.message ||
                    error?.message ||
                    "Unable to cancel subscription."
            });

        } finally {
            setActionLoading(null);
        }
    };

    const formatDate = (date: string) => {
        if (!date) return "-";

        return new Date(date).toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        });
    };

    const formatPrice = (price: number, currency: string | null) => {
        return new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: currency || "INR"
        }).format(price || 0);
    };

    const getPlanName = (subscription: SubscriptionResponseDto) => {
        const plan = subscription.plan as unknown as Record<string, unknown>;

        return String(
            plan?.name ??
            plan?.planName ??
            plan?.title ??
            "Subscription Plan"
        );
    };

    const getPlanId = (subscription?: SubscriptionResponseDto | null) =>
        (subscription?.plan as any)?.id as number | undefined;

    /* ---------- Renew / Change plan (admin, no payment) ---------- */

    // backend returns newest first
    const latestSubscription = subscriptions[0] ?? null;
    const assignPlan = async (
        planId: number,
        planName: string,
        mode: "renew" | "change"
    ) => {
        if (!companyId) return;

        const confirm = await Swal.fire({
            icon: "question",
            title: mode === "renew" ? "Renew Plan?" : "Change Plan?",
            text:
                mode === "renew"
                    ? `Do you want to renew "${planName}"?`
                    : `Do you want to change to "${planName}"?`,
            showCancelButton: true,
            confirmButtonText: mode === "renew" ? "Yes, Renew" : "Yes, Change",
            cancelButtonText: "Cancel",
            confirmButtonColor: "#064e45",
            cancelButtonColor: "#6c757d",
            reverseButtons: true
        });

        if (!confirm.isConfirmed) return;

        try {
            setActionLoading(-1);

            await subscriptionService.assignByAdmin(companyId, planId);

            await Swal.fire({
                icon: "success",
                title: mode === "renew" ? "Plan Renewed" : "Plan Changed",
                text: "Subscription has been added successfully.",
                confirmButtonColor: "#064e45"
            });

            await fetchSubscriptions(companyId);

        } catch (error: any) {
            Swal.fire({
                icon: "error",
                title: "Failed",
                text:
                    error?.response?.data?.message ||
                    error?.message ||
                    "Unable to update plan."
            });
        } finally {
            setActionLoading(null);
        }
    };

    const handleChangePlan = async () => {
        let plans: any[] = [];

        try {
            const res: any = await planService.getAll(); // ASSUMED method name
            plans = Array.isArray(res) ? res : res?.data ?? [];
        } catch (error: any) {
            Swal.fire({
                icon: "error",
                title: "Unable to load plans",
                text: error?.response?.data?.message || "Please try again."
            });
            return;
        }

        if (plans.length === 0) {
            Swal.fire({ icon: "info", title: "No plans available" });
            return;
        }

        const inputOptions: Record<string, string> = {};

        plans.forEach((p: any) => {
            inputOptions[String(p.id)] =
                `${p.planName ?? p.name} - ${p.durationInDays} days - ₹${p.price ?? 0}`;
        });

        const result = await Swal.fire({
            title: "Select a Plan",
            input: "select",
            inputOptions,
            inputValue: String(getPlanId(latestSubscription) ?? ""),
            inputPlaceholder: "Choose a plan",
            showCancelButton: true,
            confirmButtonText: "Continue",
            cancelButtonText: "Cancel",
            confirmButtonColor: "#064e45",
            cancelButtonColor: "#6c757d",
            reverseButtons: true,
            inputValidator: (value) =>
                !value ? "Please select a plan" : undefined
        });

        if (!result.isConfirmed || !result.value) return;

        const planId = Number(result.value);
        const chosen = plans.find((p: any) => p.id === planId);

        await assignPlan(
            planId,
            chosen?.planName ?? chosen?.name ?? "this plan",
            "change"
        );
    };


      const handleRenew = async () => {
        if (!companyId) return;

        // Pick the plan to renew: active one first, then the newest non-cancelled one
        const existing =
            subscriptions.find(item => item.status === "ACTIVE") ??
            subscriptions.find(item => item.status !== "CANCELLED");

        const planId = getPlanId(existing);

        if (!existing || !planId) {
            Swal.fire({
                icon: "info",
                title: "No plan to renew",
                text: "This company has no existing plan. Use Change Plan to choose one.",
                confirmButtonColor: "#064e45"
            });
            return;
        }

        const planName = getPlanName(existing);

        const confirm = await Swal.fire({
            icon: "question",
            title: "Renew Plan?",
            text: `Do you want to renew the existing plan "${planName}"?`,
            showCancelButton: true,
            confirmButtonText: "Yes, Renew",
            cancelButtonText: "Cancel",
            confirmButtonColor: "#064e45",
            cancelButtonColor: "#6c757d",
            reverseButtons: true
        });

        if (!confirm.isConfirmed) return;

        try {
            setActionLoading(-1);

            await subscriptionService.assignByAdmin(companyId, planId);

            await Swal.fire({
                icon: "success",
                title: "Plan Renewed",
                text: `"${planName}" has been renewed successfully.`,
                confirmButtonColor: "#064e45"
            });

            await fetchSubscriptions(companyId);

        } catch (error: any) {
            Swal.fire({
                icon: "error",
                title: "Renew Failed",
                text:
                    error?.response?.data?.message ||
                    error?.message ||
                    "Unable to renew plan.",
                confirmButtonColor: "#064e45"
            });
        } finally {
            setActionLoading(null);
        }
    };



    const activeCount = subscriptions.filter(
        item => item.status === "ACTIVE"
    ).length;

    const pendingCount = subscriptions.filter(
        item => item.status === "PENDING"
    ).length;

    const getStatusClass = (status: string) => {
        switch (status) {
            case "ACTIVE":
                return "sub-status-active";
            case "PENDING":
                return "sub-status-pending";
            case "EXPIRED":
                return "sub-status-expired";
            case "CANCELLED":
                return "sub-status-cancelled";
            default:
                return "";
        }
    };

    const busy = loading || !companyId || actionLoading !== null;

    return (
        <section className="company-subscription">

            <div className="subscription-page-header">

                <div>
                    <span className="subscription-eyebrow">
                        COMPANY MANAGEMENT
                    </span>

                    <h2>Subscription Details</h2>

                    <p>
                        View and manage company subscriptions.
                        {companyId && (
                            <span> Company ID: #{companyId}</span>
                        )}
                    </p>
                </div>

                <div className="subscription-header-actions">

                    <button
                        className="subscription-renew-btn"
                        disabled={busy}
                        onClick={handleRenew}
                    >
                        <i className="bi bi-arrow-repeat"></i>
                        Renew Plan
                    </button>

                    <button
                        className="subscription-change-btn"
                        disabled={busy}
                        onClick={handleChangePlan}
                    >
                        <i className="bi bi-arrow-left-right"></i>
                        Change Plan
                    </button>

                    <button
                        className="subscription-back-btn"
                        onClick={() => router.push("/super-admin/companies")}
                    >
                        <i className="bi bi-arrow-left"></i>
                        Back to Companies
                    </button>

                    <button
                        className="subscription-refresh-btn"
                        disabled={loading || !companyId}
                        onClick={() => companyId && fetchSubscriptions(companyId)}
                    >
                        <i className={`bi bi-arrow-clockwise ${loading ? "sub-spin" : ""}`}></i>
                        Refresh
                    </button>

                </div>
            </div>

            <div className="subscription-summary">

                <div className="subscription-summary-card">
                    <div className="subscription-summary-icon">
                        <i className="bi bi-card-list"></i>
                    </div>
                    <div>
                        <span>Total Subscriptions</span>
                        <h3>{loading ? "..." : subscriptions.length}</h3>
                    </div>
                </div>

                <div className="subscription-summary-card">
                    <div className="subscription-summary-icon active">
                        <i className="bi bi-check-circle"></i>
                    </div>
                    <div>
                        <span>Active Subscriptions</span>
                        <h3>{loading ? "..." : activeCount}</h3>
                    </div>
                </div>

                <div className="subscription-summary-card">
                    <div className="subscription-summary-icon pending">
                        <i className="bi bi-clock-history"></i>
                    </div>
                    <div>
                        <span>Pending Subscriptions</span>
                        <h3>{loading ? "..." : pendingCount}</h3>
                    </div>
                </div>

            </div>

            <div className="subscription-table-card">

                <div className="subscription-table-header">
                    <div>
                        <h4>Company Subscriptions</h4>
                        <p>Manage plans, payments and subscription validity.</p>
                    </div>
                </div>

                <div className="subscription-table-responsive">

                    <table className="subscription-table">

                        <thead>
                            <tr>
                                <th>#</th>
                                <th>PLAN</th>
                                <th>PRICE PAID</th>
                                <th>START DATE</th>
                                <th>END DATE</th>
                                <th>STATUS</th>
                                <th>PAYMENT ID</th>
                                <th>ACTIONS</th>
                            </tr>
                        </thead>

                        <tbody>

                            {loading ? (

                                <tr>
                                    <td colSpan={8} className="subscription-empty">
                                        <div className="subscription-loader"></div>
                                        <span>Loading subscriptions...</span>
                                    </td>
                                </tr>

                            ) : subscriptions.length === 0 ? (

                                <tr>
                                    <td colSpan={8} className="subscription-empty">
                                        <div className="subscription-empty-icon">
                                            <i className="bi bi-card-list"></i>
                                        </div>
                                        <strong>No subscriptions found</strong>
                                        <span>
                                            This company does not have any subscriptions yet.
                                            Use Change Plan to assign one.
                                        </span>
                                    </td>
                                </tr>

                            ) : (

                                subscriptions.map((subscription, index) => (

                                    <tr key={subscription.id}>

                                        <td>{index + 1}</td>

                                        <td>
                                            <div className="subscription-plan-cell">
                                                <strong>{getPlanName(subscription)}</strong>
                                                <small>
                                                    Subscription #{subscription.id}
                                                </small>
                                            </div>
                                        </td>

                                        <td>
                                            <strong>
                                                {formatPrice(
                                                    subscription.pricePaid,
                                                    subscription.currency
                                                )}
                                            </strong>
                                        </td>

                                        <td>{formatDate(subscription.startDate)}</td>

                                        <td>{formatDate(subscription.endDate)}</td>

                                        <td>
                                            <span className={`sub-status ${getStatusClass(subscription.status)}`}>
                                                {subscription.status}
                                            </span>
                                        </td>

                                        <td>
                                            <span className="subscription-payment-id">
                                                {subscription.paymentId || "No payment"}
                                            </span>
                                        </td>

                                        <td>
                                            <div className="subscription-action-buttons">

                                                {/* Edit */}
                                                <button
                                                    className="subscription-edit-btn"
                                                    disabled={actionLoading !== null}
                                                    onClick={() => handleEdit(subscription)}
                                                    title="Edit Subscription"
                                                >
                                                    <i className="bi bi-pencil-square"></i>
                                                </button>

                                                {/* Renew this plan */}
                                                {(subscription.status === "ACTIVE" ||
                                                    subscription.status === "EXPIRED") &&
                                                    getPlanId(subscription) && (
                                                        <button
                                                            className="subscription-renew-btn small"
                                                            disabled={actionLoading !== null}
                                                            onClick={() =>
                                                                assignPlan(
                                                                    getPlanId(subscription)!,
                                                                    getPlanName(subscription),
                                                                    "renew"
                                                                )
                                                            }
                                                            title="Renew this plan"
                                                        >
                                                            <i className="bi bi-arrow-repeat"></i>
                                                        </button>
                                                    )}

                                                {/* Activate */}
                                                {(subscription.status === "PENDING" ||
                                                    subscription.status === "EXPIRED") && (
                                                        <button
                                                            className="subscription-activate-btn"
                                                            disabled={actionLoading !== null}
                                                            onClick={() => handleActivate(subscription)}
                                                            title="Activate without payment"
                                                        >
                                                            {actionLoading === subscription.id ? (
                                                                <i className="bi bi-arrow-repeat sub-spin"></i>
                                                            ) : (
                                                                <i className="bi bi-check-circle"></i>
                                                            )}
                                                            Activate
                                                        </button>
                                                    )}

                                                {/* Cancel */}
                                                {(subscription.status === "PENDING" ||
                                                    subscription.status === "ACTIVE") && (
                                                        <button
                                                            className="subscription-cancel-btn"
                                                            disabled={actionLoading !== null}
                                                            onClick={() => handleCancel(subscription)}
                                                            title="Cancel subscription"
                                                        >
                                                            <i className="bi bi-x-circle"></i>
                                                        </button>
                                                    )}

                                                {subscription.status === "CANCELLED" && (
                                                    <span className="subscription-no-action">
                                                        No actions
                                                    </span>
                                                )}

                                            </div>
                                        </td>

                                    </tr>

                                ))

                            )}

                        </tbody>

                    </table>

                </div>

            </div>

        </section>
    );
}

export default CompanySubcription;