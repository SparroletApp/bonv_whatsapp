
// "use client";

// import { useCallback, useEffect, useState } from "react";
// import { useParams, useRouter } from "next/navigation";
// import Swal from "sweetalert2";

// import subscriptionService, {
//     type SubscriptionResponseDto,
// } from "@/app/apiservice/subscriptionservice";

// import "./edit-subscriptions.css";

// function EditSubscription() {
//     const params = useParams();
//     const router = useRouter();

//     const subscriptionId = Number(params.id);

//     const [subscription, setSubscription] =
//         useState<SubscriptionResponseDto | null>(null);

//     const [loading, setLoading] = useState(true);
//     const [cancelLoading, setCancelLoading] = useState(false);
//     const [error, setError] = useState("");

//     const fetchSubscription = useCallback(async () => {
//         try {
//             setLoading(true);
//             setError("");

//             if (!Number.isInteger(subscriptionId) || subscriptionId <= 0) {
//                 throw new Error("Invalid subscription ID");
//             }

//             const response = await subscriptionService.getById(subscriptionId);
//             setSubscription(response);
//         } catch (err: any) {
//             setError(
//                 err?.response?.data?.message ||
//                 err?.message ||
//                 "Unable to load subscription details."
//             );
//         } finally {
//             setLoading(false);
//         }
//     }, [subscriptionId]);

//     useEffect(() => {
//         fetchSubscription();
//     }, [fetchSubscription]);

//     const handleCancel = async () => {
//         if (!subscription) return;

//         const result = await Swal.fire({
//             title: "Cancel Subscription?",
//             text: "Are you sure you want to cancel this subscription?",
//             icon: "warning",
//             showCancelButton: true,
//             confirmButtonText: "Yes, Cancel Subscription",
//             cancelButtonText: "Keep Subscription",
//             confirmButtonColor: "#dc3545",
//             cancelButtonColor: "#064e45",
//             reverseButtons: true,
//         });

//         if (!result.isConfirmed) return;

//         try {
//             setCancelLoading(true);

//             await subscriptionService.cancel(subscription.id);

//             await Swal.fire({
//                 title: "Subscription Cancelled",
//                 text: "Your subscription has been cancelled successfully.",
//                 icon: "success",
//                 confirmButtonColor: "#064e45",
//             });

//             await fetchSubscription();
//         } catch (err: any) {
//             Swal.fire({
//                 title: "Cancellation Failed",
//                 text:
//                     err?.response?.data?.message ||
//                     err?.message ||
//                     "Unable to cancel subscription.",
//                 icon: "error",
//                 confirmButtonColor: "#064e45",
//             });
//         } finally {
//             setCancelLoading(false);
//         }
//     };

//     const formatDate = (date?: string | null) => {
//         if (!date) return "—";

//         const parsed = new Date(date);

//         if (Number.isNaN(parsed.getTime())) return "—";

//         return parsed.toLocaleDateString("en-IN", {
//             day: "2-digit",
//             month: "short",
//             year: "numeric",
//         });
//     };

//     const formatPrice = (amount?: number, currency?: string) => {
//         return new Intl.NumberFormat("en-IN", {
//             style: "currency",
//             currency: currency || "INR",
//             maximumFractionDigits: 2,
//         }).format(amount || 0);
//     };

//     const canCancel =
//         subscription?.status === "ACTIVE" ||
//         subscription?.status === "PENDING";

//     if (loading) {
//         return (
//             <div className="edit-subscription-page">
//                 <div className="subscription-loading">
//                     <span className="subscription-loader"></span>
//                     <p>Loading subscription details...</p>
//                 </div>
//             </div>
//         );
//     }

//     if (error || !subscription) {
//         return (
//             <div className="edit-subscription-page">
//                 <div className="subscription-error">
//                     <i className="bi bi-exclamation-circle"></i>
//                     <h3>Unable to Load Subscription</h3>
//                     <p>{error || "Subscription not found."}</p>

//                     <div className="subscription-error-actions">
//                         <button onClick={() => router.back()}>
//                             <i className="bi bi-arrow-left"></i>
//                             Back
//                         </button>

//                         <button onClick={fetchSubscription}>
//                             <i className="bi bi-arrow-clockwise"></i>
//                             Retry
//                         </button>
//                     </div>
//                 </div>
//             </div>
//         );
//     }

//     return (
//         <div className="edit-subscription-page">

//             {/* Header */}
//             <div className="edit-subscription-header">
//                 <div>
//                     <span className="subscription-breadcrumb">
//                         Billing / Subscriptions / Details
//                     </span>

//                     <h2>Subscription Details</h2>

//                     <p>
//                         View your company's subscription plan and billing information.
//                     </p>
//                 </div>

//                 <button
//                     className="subscription-back-btn"
//                     onClick={() => router.back()}
//                 >
//                     <i className="bi bi-arrow-left"></i>
//                     Back
//                 </button>
//             </div>

//             {/* Subscription Overview */}
//             <div className="subscription-overview-card">

//                 <div className="subscription-overview-top">
//                     <div className="subscription-plan-icon">
//                         <i className="bi bi-gem"></i>
//                     </div>

//                     <div className="subscription-plan-heading">
//                         <span>Current Subscription</span>
//                         <h3>{subscription.plan?.planName || "Subscription Plan"}</h3>
//                         <p>{subscription.companyName || "Company"}</p>
//                     </div>

//                     <span
//                         className={`subscription-status-badge ${subscription.status?.toLowerCase()}`}
//                     >
//                         <span className="status-dot"></span>
//                         {subscription.status}
//                     </span>
//                 </div>

//                 <div className="subscription-price-section">
//                     <div>
//                         <span>Amount Paid</span>
//                         <h2>
//                             {formatPrice(
//                                 subscription.pricePaid,
//                                 subscription.currency
//                             )}
//                         </h2>
//                     </div>

//                     <div className="subscription-duration">
//                         <i className="bi bi-calendar-check"></i>
//                         <div>
//                             <span>Plan Duration</span>
//                             <strong>
//                                 {subscription.plan?.durationInDays || 0} Days
//                             </strong>
//                         </div>
//                     </div>
//                 </div>

//                 <div className="subscription-progress-line">
//                     <div></div>
//                 </div>

//                 <div className="subscription-date-row">
//                     <div>
//                         <span>Start Date</span>
//                         <strong>{formatDate(subscription.startDate)}</strong>
//                     </div>

//                     <div className="subscription-date-end">
//                         <span>Expiry Date</span>
//                         <strong>{formatDate(subscription.endDate)}</strong>
//                     </div>
//                 </div>
//             </div>

//             {/* Details */}
//             <div className="subscription-details-grid">

//                 <div className="subscription-detail-card">
//                     <div className="subscription-section-heading">
//                         <i className="bi bi-info-circle"></i>
//                         <h4>Subscription Information</h4>
//                     </div>

//                     <div className="subscription-info-list">
//                         <div className="subscription-info-item">
//                             <span>Subscription ID</span>
//                             <strong>#{subscription.id}</strong>
//                         </div>

//                         <div className="subscription-info-item">
//                             <span>Company Name</span>
//                             <strong>{subscription.companyName || "—"}</strong>
//                         </div>

//                         <div className="subscription-info-item">
//                             <span>Company ID</span>
//                             <strong>{subscription.companyId}</strong>
//                         </div>

//                         <div className="subscription-info-item">
//                             <span>Plan Name</span>
//                             <strong>{subscription.plan?.planName || "—"}</strong>
//                         </div>

//                         <div className="subscription-info-item">
//                             <span>Payment ID</span>
//                             <strong className="subscription-payment-id">
//                                 {subscription.paymentId || "Not available"}
//                             </strong>
//                         </div>

//                         <div className="subscription-info-item">
//                             <span>Payment Amount</span>
//                             <strong>
//                                 {formatPrice(
//                                     subscription.pricePaid,
//                                     subscription.currency
//                                 )}
//                             </strong>
//                         </div>

//                         <div className="subscription-info-item">
//                             <span>Status</span>
//                             <strong>{subscription.status}</strong>
//                         </div>
//                     </div>
//                 </div>

//                 {/* Features */}
//                 <div className="subscription-detail-card">
//                     <div className="subscription-section-heading">
//                         <i className="bi bi-stars"></i>
//                         <h4>Included Features</h4>
//                     </div>

//                     <p className="subscription-feature-description">
//                         Features available with your selected subscription plan.
//                     </p>

//                     <div className="subscription-features-list">
//                         {subscription.plan?.features?.length ? (
//                             subscription.plan.features.map(
//                                 (feature, index) => (
//                                     <div
//                                         className="subscription-feature-item"
//                                         key={index}
//                                     >
//                                         <i className="bi bi-check-circle-fill"></i>
//                                         <span>{feature}</span>
//                                     </div>
//                                 )
//                             )
//                         ) : (
//                             <p className="subscription-no-features">
//                                 No features available.
//                             </p>
//                         )}
//                     </div>
//                 </div>
//             </div>

//             {/* Actions */}
//             <div className="subscription-action-card">
//                 <div>
//                     <h4>Subscription Management</h4>
//                     <p>
//                         To change your plan, purchase a new subscription.
//                         It will begin after your current subscription ends.
//                     </p>
//                 </div>

//                 {canCancel && (
//                     <button
//                         className="subscription-cancel-btn"
//                         onClick={handleCancel}
//                         disabled={cancelLoading}
//                     >
//                         {cancelLoading ? (
//                             <>
//                                 <span className="subscription-btn-spinner"></span>
//                                 Cancelling...
//                             </>
//                         ) : (
//                             <>
//                                 <i className="bi bi-x-circle"></i>
//                                 Cancel Subscription
//                             </>
//                         )}
//                     </button>
//                 )}

//                 {!canCancel && (
//                     <span className="subscription-no-action">
//                         No cancellation action available
//                     </span>
//                 )}
//             </div>
//         </div>
//     );
// }

// export default EditSubscription;
