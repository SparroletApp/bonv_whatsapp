"use client";

import "./dashboard.css";

import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { useRouter } from "next/navigation";

import campaignService, {
    CampaignResponse,
} from "@/app/apiservice/campaignservice";

import templateService, {
    TemplateResponse,
} from "@/app/apiservice/templateservice";

import inboxService, {
    Conversation,
} from "@/app/apiservice/inboxservice";

import categoryInsightService, {
    CategorySummary,
} from "@/app/apiservice/categoryinsightservice";

import embeddedSignupService from "@/app/apiservice/embeddedsignupservice";

import Swal from "sweetalert2";
import companyService from "../apiservice/companyservice";
import WhatsAppModal from "../WhatsappModal/page";
import PlanModal from "../planmodal/page";
import subscriptionService, { SubscriptionResponseDto } from "../apiservice/subscriptionservice";

const ROUTES = {
    campaigns: "/campaign",
    createCampaign: "/campaign/create",
    templates: "/templates",
    inbox: "/inbox",
    contacts: "/contacts",
};

const RANGES = [
    { label: "Last 7 Days", days: 7 },
    { label: "Last 30 Days", days: 30 },
    { label: "Last 90 Days", days: 90 },
    { label: "All time", days: 0 },
];

const num = (n: number) => n.toLocaleString("en-IN");

const fmtDate = (d: string | null) =>
    d
        ? new Date(d).toLocaleString(undefined, {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
        })
        : "-";

declare global {
    interface Window {
        FB?: {
            init: (options: {
                appId: string;
                autoLogAppEvents: boolean;
                xfbml: boolean;
                version: string;
            }) => void;

            login: (
                callback: (response: any) => void,
                options: Record<string, any>
            ) => void;
        };

        fbAsyncInit?: () => void;
    }
}

interface WhatsAppSignupInfo {
    wabaId: string;
    phoneNumberId: string;
}

function Dashboard() {
    const nav = useRouter();
    const [showPlanModal, setShowPlanModal] = useState(false);

    const [planModalMode, setPlanModalMode] =
        useState<"RENEW" | "CHANGE">("RENEW");

    const [companyId, setCompanyId] = useState<number>(0);
    const [campaigns, setCampaigns] = useState<CampaignResponse[]>([]);
    const [templates, setTemplates] = useState<TemplateResponse[]>([]);
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [categories, setCategories] = useState<CategorySummary[]>([]);

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");

    const [activeSubscription, setActiveSubscription] =
        useState<SubscriptionResponseDto | null>(null);

    const [upcomingSubscription, setUpcomingSubscription] =
        useState<SubscriptionResponseDto | null>(null);

    const [days, setDays] = useState(30);
    const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);

    const [metaSdkReady, setMetaSdkReady] = useState(false);
    const [connectingWhatsApp, setConnectingWhatsApp] = useState(false);

    const [signupCode, setSignupCode] = useState("");
    const [signupInfo, setSignupInfo] =
        useState<WhatsAppSignupInfo | null>(null);

    const signupStartedRef = useRef(false);
    const signupRequestStartedRef = useRef(false);

    const [currentTime, setCurrentTime] = useState<number | null>(null);

    const [whatsappConnected, setWhatsappConnected] = useState(false);

    const [whatsappConnectionChecked, setWhatsappConnectionChecked] =
        useState(false);

    const [disconnectingWhatsApp, setDisconnectingWhatsApp] = useState(false);
    const [userRole, setUserRole] = useState("");

    useEffect(() => {
        const role = sessionStorage.getItem("role");
        const id = Number(sessionStorage.getItem("companyId"));
        setUserRole(role?.trim().toUpperCase() || "");
        setCompanyId(Number.isFinite(id) && id > 0 ? id : 0);
    }, []);

    useEffect(() => {
        setCurrentTime(Date.now());
    }, []);

    
const load = useCallback(async () => {
    setRefreshing(true);
    setError("");

    try {
        const storedCompanyId = Number(
            sessionStorage.getItem("companyId")
        );

        if (
            !storedCompanyId ||
            !Number.isFinite(storedCompanyId) ||
            storedCompanyId <= 0
        ) {
            setWhatsappConnectionChecked(false);
            setError("Company ID not found. Please login again.");
            return;
        }

        const [
            c,
            t,
            i,
            k,
            company,
            subscriptions
        ] = await Promise.allSettled([
            campaignService.getByCompanyId(storedCompanyId),
            templateService.list(),
            inboxService.conversations(),
            categoryInsightService.list(),
            companyService.getCompanyById({
                id: storedCompanyId
            }),
            subscriptionService.getByCompany(storedCompanyId)
        ]);

        // CAMPAIGNS
        if (c.status === "fulfilled") {
            setCampaigns(c.value || []);
        } else {
            console.error("Campaign loading error:", c.reason);
            setCampaigns([]);
        }

        // TEMPLATES
        if (t.status === "fulfilled") {
            setTemplates(t.value || []);
        } else {
            console.error("Template loading error:", t.reason);
            setTemplates([]);
        }

        // INBOX
        if (i.status === "fulfilled") {
            setConversations(i.value || []);
        } else {
            console.error("Inbox loading error:", i.reason);
            setConversations([]);
        }

        // CATEGORY INSIGHTS
        if (k.status === "fulfilled") {
            setCategories(k.value || []);
        } else {
            console.error("Category loading error:", k.reason);
            setCategories([]);
        }

        // WHATSAPP CONNECTION CHECK
        if (company.status === "fulfilled") {
            const companyData: any =
                (company.value as any)?.data ??
                company.value;

            console.log(
                "Company WhatsApp connection response:",
                companyData
            );

            const connected =
                Boolean(companyData?.whatsappBusinessAccountId) &&
                Boolean(companyData?.whatsappPhoneNumberId);

            setWhatsappConnected(connected);

            // IMPORTANT: Mark connection check as completed.
            setWhatsappConnectionChecked(true);
        } else {
            console.error(
                "Company connection check failed:",
                company.reason
            );

            setWhatsappConnected(false);
            setWhatsappConnectionChecked(false);

            const responseData =
                (company.reason as any)?.response?.data;

            setError(
                responseData?.message ||
                responseData?.error ||
                (company.reason as any)?.message ||
                "Unable to verify your company's WhatsApp connection."
            );
        }

        // SUBSCRIPTIONS
        if (subscriptions.status === "fulfilled") {
            const subscriptionList = subscriptions.value || [];

            const active = subscriptionList
                .filter((sub) => sub.status === "ACTIVE")
                .sort(
                    (a, b) =>
                        new Date(b.endDate).getTime() -
                        new Date(a.endDate).getTime()
                )[0] || null;

            const upcoming = subscriptionList
                .filter(
                    (sub) =>
                        sub.status === "UPCOMING" &&
                        new Date(sub.endDate).getTime() > Date.now()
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
                "Subscription loading error:",
                subscriptions.reason
            );

            setActiveSubscription(null);
            setUpcomingSubscription(null);
        }

        // OTHER DASHBOARD API ERRORS
        const failed = [c, t, i, k].filter(
            (result) => result.status === "rejected"
        ).length;

        if (failed > 0) {
            console.error(
                `${failed} dashboard data sources failed.`
            );
        }

    } catch (err: any) {
        console.error("Dashboard loading error:", err);

        setError(
            err?.response?.data?.message ||
            err?.response?.data?.error ||
            err?.message ||
            "Unable to load dashboard data."
        );
    } finally {
        setLoading(false);
        setRefreshing(false);
    }
}, []);


    const handleDisconnectWhatsApp = async () => {
        const result = await Swal.fire({
            title: "Disconnect WhatsApp?",
            text: "Are you sure you want to disconnect WhatsApp from your company? Your WhatsApp connection details will be removed.",
            icon: "warning",
            showCancelButton: true,
            confirmButtonText: "Yes, Disconnect",
            cancelButtonText: "No, Keep Connected",
            confirmButtonColor: "#dc3545",
            cancelButtonColor: "#6c757d",
            reverseButtons: true,
        });

        if (!result.isConfirmed) return;

        const companyId = sessionStorage.getItem("companyId");

        if (
            !companyId ||
            !Number.isFinite(Number(companyId)) ||
            Number(companyId) <= 0
        ) {
            await Swal.fire(
                "Error",
                "Company ID not found. Please login again.",
                "error"
            );
            return;
        }

        try {
            setDisconnectingWhatsApp(true);

            const response = await companyService.disconnectWhatsApp();

            setWhatsappConnected(false);

            await Swal.fire(
                "Disconnected!",
                response?.message || "WhatsApp disconnected successfully.",
                "success"
            );

            await load();
        } catch (err: any) {
            console.error("WhatsApp disconnect error:", err);

            const data = err?.response?.data;

            await Swal.fire(
                "Disconnect Failed",
                data?.message ||
                data?.error ||
                data?.detail ||
                err?.message ||
                "Unable to disconnect WhatsApp. Please try again.",
                "error"
            );
        } finally {
            setDisconnectingWhatsApp(false);
        }
    };

    useEffect(() => {
        const appId = process.env.NEXT_PUBLIC_META_APP_ID;
        const version =
            process.env.NEXT_PUBLIC_META_GRAPH_VERSION || "v24.0";

        if (!appId) {
            console.error("NEXT_PUBLIC_META_APP_ID is missing.");
            return;
        }

        const initializeFacebookSdk = () => {
            if (!window.FB) {
                console.error("Facebook SDK is not available.");
                return;
            }

            window.FB.init({
                appId,
                autoLogAppEvents: true,
                xfbml: false,
                version,
            });

            setMetaSdkReady(true);
        };

        if (window.FB) {
            initializeFacebookSdk();
            return;
        }

        window.fbAsyncInit = initializeFacebookSdk;

        const existingScript = document.getElementById("facebook-jssdk");

        if (!existingScript) {
            const script = document.createElement("script");

            script.id = "facebook-jssdk";
            script.src = "https://connect.facebook.net/en_US/sdk.js";
            script.async = true;
            script.defer = true;
            script.crossOrigin = "anonymous";

            script.onerror = () => {
                console.error("Unable to load Facebook SDK.");

                Swal.fire(
                    "Facebook SDK Error",
                    "Unable to load Facebook SDK. Please refresh the page.",
                    "error"
                );
            };

            document.body.appendChild(script);
        }
    }, []);

    useEffect(() => {
        const handleMetaMessage = (event: MessageEvent) => {
            let hostname = "";

            try {
                hostname = new URL(event.origin).hostname;
            } catch {
                return;
            }

            if (
                hostname !== "facebook.com" &&
                !hostname.endsWith(".facebook.com")
            ) {
                return;
            }

            let messageData: any = event.data;

            if (typeof messageData === "string") {
                try {
                    messageData = JSON.parse(messageData);
                } catch {
                    return;
                }
            }

            if (!messageData || messageData.type !== "WA_EMBEDDED_SIGNUP") {
                return;
            }

            const eventType = messageData.event;

            if (eventType === "FINISH") {
                const eventDetails = messageData.data || {};

                const wabaId =
                    eventDetails.waba_id || eventDetails.wabaId;

                const phoneNumberId =
                    eventDetails.phone_number_id ||
                    eventDetails.phoneNumberId;

                if (!wabaId || !phoneNumberId) {
                    console.error(
                        "WABA ID or Phone Number ID missing:",
                        messageData
                    );

                    signupStartedRef.current = false;

                    Swal.fire(
                        "Signup Details Missing",
                        "Meta did not return the WhatsApp Business Account ID or Phone Number ID. Please try again.",
                        "error"
                    );

                    return;
                }

                setSignupInfo({
                    wabaId: String(wabaId),
                    phoneNumberId: String(phoneNumberId),
                });
            } else if (eventType === "CANCEL") {
                signupStartedRef.current = false;
                signupRequestStartedRef.current = false;

                setSignupCode("");
                setSignupInfo(null);

                Swal.fire(
                    "Signup Cancelled",
                    "You cancelled WhatsApp signup.",
                    "info"
                );
            } else if (eventType === "ERROR") {
                console.error("Meta Embedded Signup error:", messageData);

                signupStartedRef.current = false;
                signupRequestStartedRef.current = false;

                setSignupCode("");
                setSignupInfo(null);

                Swal.fire(
                    "Meta Signup Error",
                    messageData.data?.error_message ||
                    messageData.data?.message ||
                    "Something went wrong during WhatsApp signup.",
                    "error"
                );
            }
        };

        window.addEventListener("message", handleMetaMessage);

        return () => {
            window.removeEventListener("message", handleMetaMessage);
        };
    }, []);

    const launchWhatsAppSignup = () => {
        const configId = process.env.NEXT_PUBLIC_META_CONFIG_ID;

        if (!window.FB || !metaSdkReady) {
            Swal.fire(
                "Please Wait",
                "Facebook SDK is still loading. Try again in a moment.",
                "info"
            );

            return;
        }

        if (!configId) {
            Swal.fire(
                "Configuration Missing",
                "Meta Embedded Signup Configuration ID is missing.",
                "error"
            );

            return;
        }

        setSignupCode("");
        setSignupInfo(null);

        signupStartedRef.current = true;
        signupRequestStartedRef.current = false;

        window.FB.login(
            (response: any) => {
                const code = response?.authResponse?.code;

                if (code) {
                    setSignupCode(code);
                } else {
                    if (!signupStartedRef.current) {
                        return;
                    }

                    signupStartedRef.current = false;

                    Swal.fire(
                        "Signup Incomplete",
                        "Meta did not return an authorization code. Please try again.",
                        "warning"
                    );
                }
            },
            {
                config_id: configId,
                response_type: "code",
                override_default_response_type: true,
                extras: {
                    setup: {},
                    sessionInfoVersion: "3",
                },
            }
        );
    };

    useEffect(() => {
        if (
            !signupCode ||
            !signupInfo ||
            !signupStartedRef.current ||
            signupRequestStartedRef.current
        ) {
            return;
        }

        const connectWhatsApp = async () => {
            const companyId = Number(sessionStorage.getItem("companyId"));

            if (!companyId || !Number.isFinite(companyId) || companyId <= 0) {
                signupStartedRef.current = false;

                await Swal.fire(
                    "Company Missing",
                    "Company ID was not found. Please login again.",
                    "error"
                );

                return;
            }

            if (!sessionStorage.getItem("access_token")) {
                signupStartedRef.current = false;

                await Swal.fire(
                    "Login Required",
                    "Your login session has expired. Please login again.",
                    "error"
                );

                return;
            }

            signupRequestStartedRef.current = true;

            try {
                setConnectingWhatsApp(true);

                const result = await embeddedSignupService.connect({
                    code: signupCode,
                    wabaId: signupInfo.wabaId,
                    phoneNumberId: signupInfo.phoneNumberId,
                });

                signupStartedRef.current = false;
                signupRequestStartedRef.current = false;

                setSignupCode("");
                setSignupInfo(null);
                setShowWhatsAppModal(false);

                await Swal.fire(
                    "WhatsApp Connected!",
                    result?.message ||
                    "Your WhatsApp Business Account has been connected successfully.",
                    "success"
                );

                await load();
            } catch (err: any) {
                console.error("WhatsApp connection error:", err);

                signupStartedRef.current = false;
                signupRequestStartedRef.current = false;

                const data = err?.response?.data;

                await Swal.fire(
                    "Connection Failed",
                    data?.message ||
                    data?.error ||
                    data?.detail ||
                    err?.message ||
                    "Unable to connect WhatsApp. Please try again.",
                    "error"
                );

                setSignupCode("");
                setSignupInfo(null);
            } finally {
                setConnectingWhatsApp(false);
            }
        };

        connectWhatsApp();
    }, [signupCode, signupInfo, load]);

    useEffect(() => {
        load();

        const timer = setInterval(() => {
            load();
        }, 15000);

        return () => clearInterval(timer);
    }, [load]);

    const inRange = useMemo(() => {
        if (!days || currentTime === null) {
            return campaigns;
        }

        const since = currentTime - days * 24 * 60 * 60 * 1000;

        return campaigns.filter(
            (campaign) =>
                new Date(campaign.createdAt).getTime() >= since
        );
    }, [campaigns, days, currentTime]);

    const totals = useMemo(() => {
        const sum = (field: (campaign: CampaignResponse) => number) =>
            inRange.reduce(
                (total, campaign) => total + (field(campaign) || 0),
                0
            );

        const sent = sum((campaign) => campaign.sent);
        const delivered = sum((campaign) => campaign.delivered);
        const failed = sum((campaign) => campaign.failed);

        return {
            sent,
            delivered,
            failed,
            read: sum((campaign) => campaign.read),
            pending: sum((campaign) => campaign.pending),
            deliveryPct: sent
                ? Math.round((delivered / sent) * 100)
                : 0,
        };
    }, [inRange]);

    const contacts = useMemo(
        () =>
            categories.reduce(
                (total, category) =>
                    total + (category.contactCount || 0),
                0
            ),
        [categories]
    );

    const unread = useMemo(
        () =>
            conversations.reduce(
                (total, conversation) =>
                    total + (conversation.unreadCount || 0),
                0
            ),
        [conversations]
    );

    const unreadChats = conversations.filter(
        (conversation) => conversation.unreadCount > 0
    ).length;

    const approved = templates.filter(
        (template) => template.status === "APPROVED"
    ).length;

    const pendingTpl = templates.filter(
        (template) => template.status === "PENDING"
    ).length;

    const recent = useMemo(
        () =>
            [...campaigns]
                .sort((a, b) => b.id - a.id)
                .slice(0, 5),
        [campaigns]
    );

    const getRemainingDays = (endDate?: string | null) => {
        if (!endDate) return 0;

        const remaining =
            new Date(endDate).getTime() - Date.now();

        return Math.max(
            0,
            Math.ceil(remaining / (1000 * 60 * 60 * 24))
        );
    };

    const formatSubscriptionDate = (date?: string | null) => {
        if (!date) return "-";

        return new Date(date).toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
        });
    };

    const stats = [

        {
            title: "Messages Sent",
            value: num(totals.sent),
            icon: "bi-send",
            type: "blue",
            description: `${inRange.length} campaign${inRange.length === 1 ? "" : "s"
                } in this period`,
            badge: `${num(totals.pending)} pending`,
        },
        {
            title: "Messages Delivered",
            value: num(totals.delivered),
            icon: "bi-check2-circle",
            type: "purple",
            description: `${num(totals.read)} read by contacts`,
            badge: `${totals.deliveryPct}%`,
        },
        {
            title: "Unread Messages",
            value: num(unread),
            icon: "bi-chat-dots",
            type: "orange",
            description: "Awaiting your response",
            badge: `${unreadChats} chat${unreadChats === 1 ? "" : "s"
                }`,
        },
    ];

    const failedPct =
        totals.sent + totals.failed
            ? Math.round(
                (totals.failed / (totals.sent + totals.failed)) * 100
            )
            : 0;

    const circlePct =
        totals.sent + totals.failed
            ? Math.round(
                (totals.delivered /
                    (totals.sent + totals.failed)) *
                100
            )
            : 0;

    return (
        <>
            {loading && (
                <section className="whatsapp-dashboard-loading">
                    <div className="whatsapp-loading-spinner"></div>

                    <p>Checking your WhatsApp connection...</p>
                </section>
            )}

            {!loading && !whatsappConnectionChecked && (
                <section className="whatsapp-connect-required">
                    <div className="whatsapp-connect-card">
                        <div className="whatsapp-connect-icon">
                            <i className="bi bi-exclamation-circle"></i>
                        </div>

                        <h1>Unable to Check Connection</h1>

                        <p>
                            We couldn't verify your company's WhatsApp
                            connection. Please check your internet connection
                            and try again.
                        </p>

                        {error && (
                            <p className="whatsapp-manager-message">
                                {error}
                            </p>
                        )}

                        <button
                            type="button"
                            className="dashboard-connect-whatsapp"
                            onClick={load}
                            disabled={refreshing}
                        >
                            <i className="bi bi-arrow-clockwise"></i>
                            {refreshing ? "Checking..." : "Try Again"}
                        </button>
                    </div>
                </section>
            )}

            {!loading &&
                whatsappConnectionChecked &&
                !whatsappConnected && (
                    <section className="whatsapp-connect-required">
                        <div className="whatsapp-connect-card">

                            <div className="whatsapp-connect-icon">
                                <i className="bi bi-whatsapp"></i>
                            </div>

                            <span className="whatsapp-connect-label">
                                WHATSAPP BUSINESS
                            </span>

                            <h1>Connect Your WhatsApp Account</h1>

                            <p>
                                Connect your WhatsApp Business account to
                                start managing conversations, creating
                                campaigns, sending templates, and
                                communicating with your customers.
                            </p>

                            {userRole === "MANAGER" ? (
                                <button
                                    type="button"
                                    className="dashboard-connect-whatsapp"
                                    onClick={() => setShowWhatsAppModal(true)}
                                >
                                    <i className="bi bi-whatsapp"></i>
                                    Connect WhatsApp
                                </button>
                            ) : (
                                <p className="whatsapp-manager-message">
                                    Please contact your manager to connect
                                    the company's WhatsApp Business account.
                                </p>
                            )}

                            <div className="whatsapp-connect-features">

                                <div>
                                    <i className="bi bi-chat-dots"></i>
                                    <span>Manage Conversations</span>
                                </div>

                                <div>
                                    <i className="bi bi-megaphone"></i>
                                    <span>Send Campaigns</span>
                                </div>

                                <div>
                                    <i className="bi bi-file-earmark-text"></i>
                                    <span>Manage Templates</span>
                                </div>

                            </div>
                        </div>
                    </section>
                )}

            {!loading &&
                whatsappConnectionChecked &&
                whatsappConnected && (
                    <section className="dashboard">

                        {/* SUBSCRIPTION OVERVIEW */}
                        {(activeSubscription || upcomingSubscription) && (
                            <div className="dashboard-subscription-overview">

                                {/* ACTIVE SUBSCRIPTION */}
                                {activeSubscription && (
                                    <div className="subscription-overview-card active-subscription-card">

                                        <div className="subscription-overview-icon">
                                            <i className="bi bi-patch-check-fill"></i>
                                        </div>

                                        <div className="subscription-overview-content">

                                            <div className="subscription-overview-heading">
                                                <h3>Active Plan</h3>
                                                <span className="subscription-status-active">
                                                    ACTIVE
                                                </span>
                                            </div>

                                            <h2>
                                                {activeSubscription.plan?.planName || "Current Plan" }
                                            </h2>

                                            <div className="subscription-overview-details">
                                                <span>
                                                    <i className="bi bi-calendar-check"></i>
                                                    Started: {formatSubscriptionDate(
                                                        activeSubscription.startDate
                                                    )}
                                                </span>

                                                <span>
                                                    <i className="bi bi-calendar-x"></i>
                                                    Expires: {formatSubscriptionDate(
                                                        activeSubscription.endDate
                                                    )}
                                                </span>
                                            </div>

                                            <div className="subscription-days-left">
                                                <strong>
                                                    {getRemainingDays(activeSubscription.endDate)}
                                                </strong>
                                                <span>days remaining</span>
                                            </div>

                                        </div>
                                    </div>
                                )}

                                {/* UPCOMING SUBSCRIPTION */}
                                {upcomingSubscription && (
                                    <div className="subscription-overview-card upcoming-subscription-card">

                                        <div className="subscription-overview-icon upcoming-icon">
                                            <i className="bi bi-calendar2-plus-fill"></i>
                                        </div>

                                        <div className="subscription-overview-content">

                                            <div className="subscription-overview-heading">
                                                <h3>Upcoming Plan</h3>
                                                <span className="subscription-status-upcoming">
                                                    UPCOMING
                                                </span>
                                            </div>

                                            <h2>
                                                {upcomingSubscription.plan?.planName || "Upcoming Plan" }
                                            </h2>

                                            <div className="subscription-overview-details">
                                                <span>
                                                    <i className="bi bi-calendar-check"></i>
                                                    Starts: {formatSubscriptionDate(
                                                        upcomingSubscription.startDate
                                                    )}
                                                </span>

                                                <span>
                                                    <i className="bi bi-calendar-x"></i>
                                                    Expires: {formatSubscriptionDate(
                                                        upcomingSubscription.endDate
                                                    )}
                                                </span>
                                            </div>

                                            <div className="upcoming-start-info">
                                                <i className="bi bi-info-circle"></i>
                                                This plan will activate after your current
                                                subscription ends.
                                            </div>

                                        </div>
                                    </div>
                                )}

                            </div>
                        )}

                        <div className="dashboard-header">
                            <div>
                                <span className="dashboard-subtitle">
                                    OVERVIEW
                                </span>

                                <h1>Dashboard</h1>

                                <p>
                                    Welcome back! Here's what's happening
                                    with your WhatsApp account.
                                </p>
                            </div>

                            <div className="dashboard-header-actions">
                                <button
                                    type="button"
                                    className="dashboard-plan-btn renew-plan-btn"
                                    onClick={() => {
                                        setPlanModalMode("RENEW");
                                        setShowPlanModal(true);
                                    }}
                                >
                                    <i className="bi bi-arrow-repeat"></i>
                                    Renew Plan
                                </button>

                                <button
                                    type="button"
                                    className="dashboard-plan-btn change-plan-btn"
                                    onClick={() => {
                                        setPlanModalMode("CHANGE");
                                        setShowPlanModal(true);
                                    }}
                                >
                                    <i className="bi bi-box-seam"></i>
                                    Change Plan
                                </button>
                                {userRole === "MANAGER" && (
                                    <button
                                        type="button"
                                        className="dashboard-connect-whatsapp disconnect-whatsapp-btn"
                                        onClick={handleDisconnectWhatsApp}
                                        disabled={disconnectingWhatsApp}
                                    >
                                        <i className="bi bi-whatsapp"></i>

                                        {disconnectingWhatsApp
                                            ? "Disconnecting..."
                                            : "Disconnect WhatsApp"}
                                    </button>
                                )}

                                <select
                                    className="dashboard-date-btn dashboard-range"
                                    value={days}
                                    onChange={(event) =>
                                        setDays(Number(event.target.value))
                                    }
                                >
                                    {RANGES.map((range) => (
                                        <option
                                            key={range.days}
                                            value={range.days}
                                        >
                                            {range.label}
                                        </option>
                                    ))}
                                </select>

                                <button
                                    className="dashboard-refresh-btn"
                                    aria-label="Refresh"
                                    onClick={load}
                                    disabled={refreshing}
                                >
                                    <i
                                        className={`bi bi-arrow-clockwise ${refreshing ? "spin" : ""
                                            }`}
                                    ></i>
                                </button>

                            </div>
                        </div>

                        {error && (
                            <div className="dashboard-error">
                                {error}
                            </div>
                        )}

                        <div className="dashboard-stats">
                            {stats.map((item) => (
                                <div
                                    className="stat-card"
                                    key={item.title}
                                >
                                    <div className="stat-card-top">

                                        <div className={`stat-icon ${item.type}`}>
                                            <i className={`bi ${item.icon}`}></i>
                                        </div>

                                        <span className="stat-change">
                                            {item.badge}
                                        </span>

                                    </div>

                                    <div className="stat-info">
                                        <p>{item.title}</p>

                                        <h2>
                                            {loading ? "…" : item.value}
                                        </h2>

                                        <span>{item.description}</span>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="dashboard-middle">

                            <div className="dashboard-panel analytics-panel">

                                <div className="panel-header">
                                    <div>
                                        <h3>Get Started</h3>
                                        <p>
                                            Create something new for your customers
                                        </p>
                                    </div>
                                </div>

                                <div className="create-actions">

                                    <button
                                        className="create-card campaign"
                                        onClick={() =>
                                            nav.push(ROUTES.createCampaign)
                                        }
                                    >
                                        <div className="create-card-icon">
                                            <i className="bi bi-megaphone"></i>
                                        </div>

                                        <h4>Create Campaign</h4>

                                        <p>
                                            Send an approved template to a group
                                            of contacts.
                                        </p>

                                        <span className="create-card-meta">
                                            {campaigns.length} campaign
                                            {campaigns.length === 1 ? "" : "s"} so far
                                        </span>

                                        <span className="create-card-cta">
                                            + New campaign{" "}
                                            <i className="bi bi-arrow-right"></i>
                                        </span>
                                    </button>

                                    <button
                                        className="create-card template"
                                        onClick={() =>
                                            nav.push(ROUTES.templates)
                                        }
                                    >
                                        <div className="create-card-icon">
                                            <i className="bi bi-file-earmark-plus"></i>
                                        </div>

                                        <h4>Create Template</h4>

                                        <p>
                                            Design a message and submit it to Meta
                                            for approval.
                                        </p>

                                        <span className="create-card-meta">
                                            {templates.length} total · {approved}{" "}
                                            approved · {pendingTpl} pending
                                        </span>

                                        <span className="create-card-cta">
                                            + New template{" "}
                                            <i className="bi bi-arrow-right"></i>
                                        </span>
                                    </button>

                                </div>
                            </div>

                            <div className="dashboard-panel quick-actions-panel">

                                <div className="panel-header">
                                    <div>
                                        <h3>Quick Actions</h3>
                                        <p>Manage your WhatsApp easily</p>
                                    </div>
                                </div>

                                <div className="quick-actions-list">

                                    <button
                                        className="quick-action"
                                        onClick={() =>
                                            nav.push(ROUTES.contacts)
                                        }
                                    >
                                        <div className="quick-action-icon green">
                                            <i className="bi bi-person-plus"></i>
                                        </div>

                                        <div>
                                            <h4>Contacts</h4>
                                            <p>{num(contacts)} saved contacts</p>
                                        </div>

                                        <i className="bi bi-arrow-up-right action-arrow"></i>
                                    </button>

                                    <button
                                        className="quick-action"
                                        onClick={() =>
                                            nav.push(ROUTES.campaigns)
                                        }
                                    >
                                        <div className="quick-action-icon blue">
                                            <i className="bi bi-megaphone"></i>
                                        </div>

                                        <div>
                                            <h4>All Campaigns</h4>
                                            <p>View counts and recipients</p>
                                        </div>

                                        <i className="bi bi-arrow-up-right action-arrow"></i>
                                    </button>

                                    <button
                                        className="quick-action"
                                        onClick={() =>
                                            nav.push(ROUTES.templates)
                                        }
                                    >
                                        <div className="quick-action-icon purple">
                                            <i className="bi bi-file-earmark-text"></i>
                                        </div>

                                        <div>
                                            <h4>All Templates</h4>
                                            <p>
                                                {templates.length} in your account
                                            </p>
                                        </div>

                                        <i className="bi bi-arrow-up-right action-arrow"></i>
                                    </button>

                                    <button
                                        className="quick-action"
                                        onClick={() =>
                                            nav.push(ROUTES.inbox)
                                        }
                                    >
                                        <div className="quick-action-icon orange">
                                            <i className="bi bi-chat-left-text"></i>
                                        </div>

                                        <div>
                                            <h4>Open Inbox</h4>

                                            <p>
                                                {unread} unread message
                                                {unread === 1 ? "" : "s"}
                                            </p>
                                        </div>

                                        <i className="bi bi-arrow-up-right action-arrow"></i>
                                    </button>

                                </div>
                            </div>
                        </div>

                        <div className="dashboard-bottom">
                            <div className="dashboard-panel recent-activity-panel">
                                <div className="panel-header">
                                    <div>
                                        <h3>Recent Activity</h3>
                                        <p>Latest campaigns</p>
                                    </div>
                                    <button
                                        className="view-all-btn"
                                        onClick={() =>
                                            nav.push(ROUTES.campaigns)
                                        }
                                    >
                                        View All{" "}
                                        <i className="bi bi-arrow-right"></i>
                                    </button>
                                </div>

                                <div className="activity-table-wrapper">

                                    <table className="activity-table">

                                        <thead>
                                            <tr>
                                                <th>NAME</th>
                                                <th>TEMPLATE</th>
                                                <th>DATE</th>
                                                <th>MESSAGES</th>
                                                <th>STATUS</th>
                                            </tr>
                                        </thead>

                                        <tbody>

                                            {!loading && recent.length === 0 && (
                                                <tr>
                                                    <td
                                                        colSpan={5}
                                                        className="activity-empty"
                                                    >
                                                        No campaigns yet. Create
                                                        your first campaign above.
                                                    </td>
                                                </tr>
                                            )}

                                            {recent.map((item) => (
                                                <tr
                                                    key={item.id}
                                                    className="activity-row"
                                                    onClick={() =>
                                                        nav.push(ROUTES.campaigns)
                                                    }
                                                >
                                                    <td>
                                                        <div className="activity-name">

                                                            <div className="activity-icon">
                                                                <i className="bi bi-whatsapp"></i>
                                                            </div>

                                                            <strong>
                                                                {item.name}
                                                            </strong>

                                                        </div>
                                                    </td>

                                                    <td>{item.templateName}</td>

                                                    <td>
                                                        {fmtDate(item.createdAt)}
                                                    </td>

                                                    <td>
                                                        {num(item.sent)} /{" "}
                                                        {num(item.total)}
                                                    </td>

                                                    <td>
                                                        <span
                                                            className={`activity-status ${item.status === "COMPLETED"
                                                                ? "completed"
                                                                : item.status === "FAILED"
                                                                    ? "failed"
                                                                    : "progress"
                                                                }`}
                                                        >
                                                            {item.status === "COMPLETED"
                                                                ? "Completed"
                                                                : item.status === "FAILED"
                                                                    ? "Failed"
                                                                    : "In Progress"}
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))}

                                        </tbody>
                                    </table>

                                </div>
                            </div>

                            <div className="dashboard-panel delivery-panel">

                                <div className="panel-header">
                                    <div>
                                        <h3>Delivery Overview</h3>
                                        <p>Message delivery performance</p>
                                    </div>
                                </div>

                                <div className="delivery-chart">

                                    <div
                                        className="delivery-circle"
                                        style={{
                                            background: `conic-gradient(#25d366 ${circlePct * 3.6
                                                }deg, #fde2e2 0deg)`,
                                        }}
                                    >
                                        <div className="delivery-circle-inner">
                                            <h2>{circlePct}%</h2>
                                            <span>Delivered</span>
                                        </div>
                                    </div>

                                </div>

                                <div className="delivery-details">

                                    <div>
                                        <span>
                                            <i className="legend-dot sent-dot"></i>{" "}
                                            Delivered
                                        </span>

                                        <strong>
                                            {num(totals.delivered)}
                                        </strong>
                                    </div>

                                    <div>
                                        <span>
                                            <i className="legend-dot failed-dot"></i>{" "}
                                            Failed ({failedPct}%)
                                        </span>

                                        <strong>
                                            {num(totals.failed)}
                                        </strong>
                                    </div>

                                </div>
                            </div>
                        </div>

                    </section>
                )}

            {userRole === "MANAGER" && showWhatsAppModal && (
                <WhatsAppModal
                    onClose={() => setShowWhatsAppModal(false)}
                    onConnected={async () => {
                        setShowWhatsAppModal(false);
                        await load();
                    }}
                />
            )}

            {showPlanModal && (
                <PlanModal
                    open={showPlanModal}
                    companyId={companyId}
                    mode={planModalMode}
                    onClose={() => setShowPlanModal(false)}
                    onChanged={async () => {
                        setShowPlanModal(false);
                        await load();
                    }}
                />
            )}
        </>
    );
}

export default Dashboard;
