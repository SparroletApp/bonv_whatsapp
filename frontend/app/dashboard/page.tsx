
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

import Swal from "sweetalert2";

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

    // Dashboard data
    const [campaigns, setCampaigns] = useState<CampaignResponse[]>([]);
    const [templates, setTemplates] = useState<TemplateResponse[]>([]);
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [categories, setCategories] = useState<CategorySummary[]>([]);

    // Dashboard states
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");
    const [days, setDays] = useState(30);

    // WhatsApp states
    const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
    const [metaSdkReady, setMetaSdkReady] = useState(false);
    const [connectingWhatsApp, setConnectingWhatsApp] = useState(false);

    const [signupCode, setSignupCode] = useState("");
    const [signupInfo, setSignupInfo] =
        useState<WhatsAppSignupInfo | null>(null);

    const signupStartedRef = useRef(false);
    const signupRequestStartedRef = useRef(false);

    const [currentTime, setCurrentTime] = useState<number | null>(null);

    // --------------------------------------------------
    // CURRENT TIME
    // --------------------------------------------------

    useEffect(() => {
        setCurrentTime(Date.now());
    }, []);

    // --------------------------------------------------
    // FACEBOOK SDK INITIALIZATION
    // --------------------------------------------------

    useEffect(() => {
        const appId = process.env.NEXT_PUBLIC_META_APP_ID;

        const version =
            process.env.NEXT_PUBLIC_META_GRAPH_VERSION || "v24.0";

        if (!appId) {
            console.error(
                "NEXT_PUBLIC_META_APP_ID is missing."
            );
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

            console.log("Facebook SDK initialized.");

            setMetaSdkReady(true);
        };

        if (window.FB) {
            initializeFacebookSdk();
            return;
        }

        window.fbAsyncInit = initializeFacebookSdk;

        const existingScript =
            document.getElementById("facebook-jssdk");

        if (!existingScript) {
            const script = document.createElement("script");

            script.id = "facebook-jssdk";
            script.src =
                "https://connect.facebook.net/en_US/sdk.js";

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

    // --------------------------------------------------
    // META EMBEDDED SIGNUP MESSAGE LISTENER
    // --------------------------------------------------

    useEffect(() => {
        const handleMetaMessage = (event: MessageEvent) => {
            let hostname = "";

            try {
                hostname = new URL(event.origin).hostname;
            } catch {
                return;
            }

            // Accept only Facebook-origin messages.
            if (
                hostname !== "facebook.com" &&
                !hostname.endsWith(".facebook.com")
            ) {
                return;
            }

            let messageData: any = event.data;

            // Some SDK messages may arrive as JSON strings.
            if (typeof messageData === "string") {
                try {
                    messageData = JSON.parse(messageData);
                } catch {
                    return;
                }
            }

            if (
                !messageData ||
                messageData.type !== "WA_EMBEDDED_SIGNUP"
            ) {
                return;
            }

            console.log(
                "Meta Embedded Signup event:",
                messageData
            );

            const eventType = messageData.event;

            // ------------------------------------------
            // SIGNUP FINISHED
            // ------------------------------------------

            if (eventType === "FINISH") {
                const eventDetails = messageData.data || {};

                const wabaId =
                    eventDetails.waba_id ||
                    eventDetails.wabaId;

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
                        "Meta did not return the WhatsApp Business Account ID or Phone Number ID. Please check the browser console.",
                        "error"
                    );

                    return;
                }

                console.log(
                    "WhatsApp signup details received:",
                    {
                        wabaId,
                        phoneNumberId,
                    }
                );

                setSignupInfo({
                    wabaId: String(wabaId),
                    phoneNumberId: String(phoneNumberId),
                });
            }

            // ------------------------------------------
            // SIGNUP CANCELLED
            // ------------------------------------------

            else if (eventType === "CANCEL") {
                console.warn(
                    "WhatsApp signup cancelled:",
                    messageData
                );

                signupStartedRef.current = false;
                signupRequestStartedRef.current = false;

                setSignupCode("");
                setSignupInfo(null);

                Swal.fire(
                    "Signup Cancelled",
                    "You cancelled WhatsApp signup.",
                    "info"
                );
            }

            // ------------------------------------------
            // SIGNUP ERROR
            // ------------------------------------------

            else if (eventType === "ERROR") {
                console.error(
                    "Meta Embedded Signup error:",
                    messageData
                );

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

        window.addEventListener(
            "message",
            handleMetaMessage
        );

        return () => {
            window.removeEventListener(
                "message",
                handleMetaMessage
            );
        };
    }, []);

    // --------------------------------------------------
    // LAUNCH WHATSAPP EMBEDDED SIGNUP
    // --------------------------------------------------

    const launchWhatsAppSignup = () => {
        const configId =
            process.env.NEXT_PUBLIC_META_CONFIG_ID;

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

        // Reset previous signup information.
        setSignupCode("");
        setSignupInfo(null);

        signupStartedRef.current = true;
        signupRequestStartedRef.current = false;

        console.log("Starting Meta WhatsApp Embedded Signup.");

        window.FB.login(
            (response: any) => {
                console.log(
                    "Facebook login callback received."
                );

                const code =
                    response?.authResponse?.code;

                if (code) {
                    console.log(
                        "Meta authorization code received."
                    );

                    setSignupCode(code);
                } else {
                    console.warn(
                        "Meta authorization code was not returned."
                    );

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

                auth_type: "rerequest",

                extras: {
                    featureType:
                        "whatsapp_business_app_onboarding",

                    sessionInfoVersion: "3",

                    feature: "app_only_install",
                },
            }
        );
    };

    // --------------------------------------------------
    // CONNECT WHATSAPP TO BACKEND
    // --------------------------------------------------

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
            const companyId = Number(
                sessionStorage.getItem("companyId")
            );

            const accessToken =
                sessionStorage.getItem("access_token");

            if (!companyId || Number.isNaN(companyId)) {
                signupStartedRef.current = false;

                Swal.fire(
                    "Company Missing",
                    "Company ID was not found. Please login again.",
                    "error"
                );

                return;
            }

            if (!accessToken) {
                signupStartedRef.current = false;

                Swal.fire(
                    "Login Required",
                    "Your login session has expired. Please login again.",
                    "error"
                );

                return;
            }

            const apiBaseUrl =
                process.env.NEXT_PUBLIC_API_BASE_URL;

            if (!apiBaseUrl) {
                signupStartedRef.current = false;

                Swal.fire(
                    "Configuration Error",
                    "Backend API URL is missing. Check NEXT_PUBLIC_API_BASE_URL.",
                    "error"
                );

                return;
            }

            // Prevent duplicate API calls.
            signupRequestStartedRef.current = true;

            try {
                setConnectingWhatsApp(true);

                console.log(
                    "Sending Embedded Signup details to backend:",
                    {
                        companyId,
                        wabaId: signupInfo.wabaId,
                        phoneNumberId: signupInfo.phoneNumberId,
                        hasAuthorizationCode: !!signupCode,
                    }
                );

                const response = await fetch(
                    `${apiBaseUrl.replace(/\/$/, "")}/api/whatsapp/embedded-signup/connect`,
                    {
                        method: "POST",

                        headers: {
                            "Content-Type": "application/json",

                            Authorization: `Bearer ${accessToken}`,

                            "X-Company-Id": String(companyId),
                        },

                        body: JSON.stringify({
                            code: signupCode,
                            wabaId: signupInfo.wabaId,
                            phoneNumberId:
                                signupInfo.phoneNumberId,
                        }),
                    }
                );

                // Handle JSON and text responses.
                const responseText =
                    await response.text();

                let result: any = null;

                if (responseText) {
                    try {
                        result = JSON.parse(responseText);
                    } catch {
                        result = {
                            message: responseText,
                        };
                    }
                }

                console.log(
                    "Embedded Signup backend response:",
                    {
                        status: response.status,
                        ok: response.ok,
                        result,
                    }
                );

                if (!response.ok) {
                    throw new Error(
                        result?.message ||
                            result?.error ||
                            result?.detail ||
                            `WhatsApp connection failed. HTTP ${response.status}`
                    );
                }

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

                // Refresh dashboard information.
                await load();

            } catch (error: any) {
                console.error(
                    "WhatsApp connection error:",
                    error
                );

                signupStartedRef.current = false;
                signupRequestStartedRef.current = false;

                await Swal.fire(
                    "Connection Failed",
                    error?.message ||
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

    }, [signupCode, signupInfo]);

    // --------------------------------------------------
    // LOAD DASHBOARD DATA
    // --------------------------------------------------

    const load = useCallback(async () => {
        setRefreshing(true);

        try {
            const companyId = Number(
                sessionStorage.getItem("companyId")
            );

            if (!companyId || Number.isNaN(companyId)) {
                setError(
                    "Company ID not found. Please login again."
                );

                setLoading(false);
                setRefreshing(false);

                return;
            }

            const [c, t, i, k] =
                await Promise.allSettled([
                    campaignService.getByCompanyId(companyId),

                    templateService.list(),

                    inboxService.conversations(),

                    categoryInsightService.list(),
                ]);

            if (c.status === "fulfilled") {
                setCampaigns(c.value);
            } else {
                console.error(
                    "Campaign loading error:",
                    c.reason
                );

                setCampaigns([]);
            }

            if (t.status === "fulfilled") {
                setTemplates(t.value);
            } else {
                console.error(
                    "Template loading error:",
                    t.reason
                );
            }

            if (i.status === "fulfilled") {
                setConversations(i.value);
            } else {
                console.error(
                    "Inbox loading error:",
                    i.reason
                );
            }

            if (k.status === "fulfilled") {
                setCategories(k.value);
            } else {
                console.error(
                    "Category loading error:",
                    k.reason
                );
            }

            const failed = [c, t, i, k].filter(
                (r) => r.status === "rejected"
            ).length;

            setError(
                failed
                    ? `${failed} of 4 data sources could not be loaded.`
                    : ""
            );

        } catch (err) {
            console.error(
                "Dashboard loading error:",
                err
            );

            setError(
                "Unable to load dashboard data."
            );

        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    // --------------------------------------------------
    // DASHBOARD REFRESH
    // --------------------------------------------------

    useEffect(() => {
        load();

        const timer = setInterval(() => {
            load();
        }, 15000);

        return () => clearInterval(timer);
    }, [load]);

    // --------------------------------------------------
    // FILTER CAMPAIGNS BY DATE
    // --------------------------------------------------

    const inRange = useMemo(() => {
        if (!days || currentTime === null) {
            return campaigns;
        }

        const since =
            currentTime -
            days * 24 * 60 * 60 * 1000;

        return campaigns.filter(
            (c) =>
                new Date(c.createdAt).getTime() >= since
        );
    }, [campaigns, days, currentTime]);

    // --------------------------------------------------
    // CAMPAIGN TOTALS
    // --------------------------------------------------

    const totals = useMemo(() => {
        const sum = (
            f: (c: CampaignResponse) => number
        ) =>
            inRange.reduce(
                (s, c) => s + (f(c) || 0),
                0
            );

        const sent = sum((c) => c.sent);

        const delivered = sum((c) => c.delivered);

        const failed = sum((c) => c.failed);

        return {
            sent,
            delivered,
            failed,
            read: sum((c) => c.read),
            pending: sum((c) => c.pending),

            deliveryPct: sent
                ? Math.round(
                      (delivered / sent) * 100
                  )
                : 0,
        };
    }, [inRange]);

    // --------------------------------------------------
    // CONTACT TOTALS
    // --------------------------------------------------

    const contacts = useMemo(
        () =>
            categories.reduce(
                (s, c) =>
                    s + (c.contactCount || 0),
                0
            ),
        [categories]
    );

    // --------------------------------------------------
    // UNREAD MESSAGES
    // --------------------------------------------------

    const unread = useMemo(
        () =>
            conversations.reduce(
                (s, c) =>
                    s + (c.unreadCount || 0),
                0
            ),
        [conversations]
    );

    const unreadChats = conversations.filter(
        (c) => c.unreadCount > 0
    ).length;

    // --------------------------------------------------
    // TEMPLATE COUNTS
    // --------------------------------------------------

    const approved = templates.filter(
        (t) => t.status === "APPROVED"
    ).length;

    const pendingTpl = templates.filter(
        (t) => t.status === "PENDING"
    ).length;

    // --------------------------------------------------
    // RECENT CAMPAIGNS
    // --------------------------------------------------

    const recent = useMemo(
        () =>
            [...campaigns]
                .sort((a, b) => b.id - a.id)
                .slice(0, 5),
        [campaigns]
    );

    // --------------------------------------------------
    // DASHBOARD STATS
    // --------------------------------------------------

    const stats = [
        {
            title: "Total Contacts",
            value: num(contacts),
            icon: "bi-people",
            type: "green",
            description: `Across ${categories.length} categor${
                categories.length === 1 ? "y" : "ies"
            }`,
            badge: `${categories.length} categories`,
        },
        {
            title: "Messages Sent",
            value: num(totals.sent),
            icon: "bi-send",
            type: "blue",
            description: `${inRange.length} campaign${
                inRange.length === 1 ? "" : "s"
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
            badge: `${unreadChats} chat${
                unreadChats === 1 ? "" : "s"
            }`,
        },
    ];

    // --------------------------------------------------
    // DELIVERY CHART
    // --------------------------------------------------

    const failedPct =
        totals.sent + totals.failed
            ? Math.round(
                  (totals.failed /
                      (totals.sent + totals.failed)) *
                      100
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

    // --------------------------------------------------
    // DASHBOARD UI
    // --------------------------------------------------

    return (
        <>
            <section className="dashboard">

                {/* HEADER */}

                <div className="dashboard-header">
                    <div>
                        <span className="dashboard-subtitle">
                            OVERVIEW
                        </span>

                        <h1>Dashboard</h1>

                        <p>
                            Welcome back! Here's what's happening with
                            your WhatsApp account.
                        </p>
                    </div>

                    <div className="dashboard-header-actions">

                        <button
                            type="button"
                            className="dashboard-connect-whatsapp"
                            onClick={() =>
                                setShowWhatsAppModal(true)
                            }
                        >
                            <i className="bi bi-whatsapp"></i>
                            Connect WhatsApp
                        </button>

                        <select
                            className="dashboard-date-btn dashboard-range"
                            value={days}
                            onChange={(e) =>
                                setDays(
                                    Number(e.target.value)
                                )
                            }
                        >
                            {RANGES.map((r) => (
                                <option
                                    key={r.days}
                                    value={r.days}
                                >
                                    {r.label}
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
                                className={`bi bi-arrow-clockwise ${
                                    refreshing ? "spin" : ""
                                }`}
                            ></i>
                        </button>

                    </div>
                </div>

                {/* ERROR */}

                {error && (
                    <div className="dashboard-error">
                        {error}
                    </div>
                )}

                {/* STATS */}

                <div className="dashboard-stats">
                    {stats.map((item) => (
                        <div
                            className="stat-card"
                            key={item.title}
                        >
                            <div className="stat-card-top">
                                <div
                                    className={`stat-icon ${item.type}`}
                                >
                                    <i
                                        className={`bi ${item.icon}`}
                                    ></i>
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

                {/* MIDDLE SECTION */}

                <div className="dashboard-middle">

                    {/* GET STARTED */}

                    <div className="dashboard-panel analytics-panel">
                        <div className="panel-header">
                            <div>
                                <h3>Get Started</h3>

                                <p>
                                    Create something new for your
                                    customers
                                </p>
                            </div>
                        </div>

                        <div className="create-actions">

                            <button
                                className="create-card campaign"
                                onClick={() =>
                                    nav.push(
                                        ROUTES.createCampaign
                                    )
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
                                    {campaigns.length === 1
                                        ? ""
                                        : "s"}{" "}
                                    so far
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

                    {/* QUICK ACTIONS */}

                    <div className="dashboard-panel quick-actions-panel">
                        <div className="panel-header">
                            <div>
                                <h3>Quick Actions</h3>

                                <p>
                                    Manage your WhatsApp easily
                                </p>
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

                                    <p>
                                        {num(contacts)} saved contacts
                                    </p>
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

                                    <p>
                                        View counts and recipients
                                    </p>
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

                {/* BOTTOM SECTION */}

                <div className="dashboard-bottom">

                    {/* RECENT ACTIVITY */}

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
                                    {!loading &&
                                        recent.length === 0 && (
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
                                                nav.push(
                                                    ROUTES.campaigns
                                                )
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

                                            <td>
                                                {item.templateName}
                                            </td>

                                            <td>
                                                {fmtDate(item.createdAt)}
                                            </td>

                                            <td>
                                                {num(item.sent)} /{" "}
                                                {num(item.total)}
                                            </td>

                                            <td>
                                                <span
                                                    className={`activity-status ${
                                                        item.status ===
                                                        "COMPLETED"
                                                            ? "completed"
                                                            : item.status ===
                                                              "FAILED"
                                                            ? "failed"
                                                            : "progress"
                                                    }`}
                                                >
                                                    {item.status ===
                                                    "COMPLETED"
                                                        ? "Completed"
                                                        : item.status ===
                                                          "FAILED"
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

                    {/* DELIVERY OVERVIEW */}

                    <div className="dashboard-panel delivery-panel">
                        <div className="panel-header">
                            <div>
                                <h3>Delivery Overview</h3>

                                <p>
                                    Message delivery performance
                                </p>
                            </div>
                        </div>

                        <div className="delivery-chart">
                            <div
                                className="delivery-circle"
                                style={{
                                    background: `conic-gradient(#25d366 ${
                                        circlePct * 3.6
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

            {/* WHATSAPP CONNECT MODAL */}

            {showWhatsAppModal && (
                <div
                    className="whatsapp-modal-overlay"
                    onClick={() => {
                        if (!connectingWhatsApp) {
                            setShowWhatsAppModal(false);
                        }
                    }}
                >
                    <div
                        className="whatsapp-connect-modal"
                        onClick={(e) => e.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="whatsapp-modal-title"
                    >
                        <button
                            type="button"
                            className="whatsapp-modal-close"
                            onClick={() =>
                                setShowWhatsAppModal(false)
                            }
                            disabled={connectingWhatsApp}
                            aria-label="Close"
                        >
                            <i className="bi bi-x-lg"></i>
                        </button>

                        <div className="whatsapp-modal-logo">
                            <i className="bi bi-whatsapp"></i>
                        </div>

                        <h2 id="whatsapp-modal-title">
                            Connect your WhatsApp
                        </h2>

                        <p className="whatsapp-modal-description">
                            Connect your WhatsApp Business Account to send
                            campaigns, manage conversations and communicate
                            with your customers directly from WhatsAppPro.
                        </p>

                        <div className="whatsapp-connect-benefits">
                            <div>
                                <i className="bi bi-check-circle-fill"></i>
                                Connect your WhatsApp Business Account
                            </div>

                            <div>
                                <i className="bi bi-check-circle-fill"></i>
                                Send and manage WhatsApp campaigns
                            </div>

                            <div>
                                <i className="bi bi-check-circle-fill"></i>
                                Manage customer conversations
                            </div>
                        </div>

                        <button
                            type="button"
                            className="whatsapp-facebook-login"
                            onClick={launchWhatsAppSignup}
                            disabled={
                                !metaSdkReady ||
                                connectingWhatsApp
                            }
                        >
                            <i className="bi bi-facebook"></i>

                            {!metaSdkReady
                                ? "Loading Facebook..."
                                : "Continue with Facebook"}
                        </button>

                        {connectingWhatsApp && (
                            <div className="whatsapp-connecting-status">
                                <span className="whatsapp-loading-spinner"></span>

                                Connecting your WhatsApp account...
                            </div>
                        )}

                        <p className="whatsapp-modal-footer">
                            You will be redirected to Meta to authorize your
                            WhatsApp Business Account.
                        </p>
                    </div>
                </div>
            )}
        </>
    );
}

export default Dashboard;
