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

import billingService, {
    WalletInfo,
} from "@/app/apiservice/billingservice";

import Swal from "sweetalert2";
import companyService from "../apiservice/companyservice";

const ROUTES = {
    campaigns: "/campaign",
    createCampaign: "/campaign/create",
    templates: "/templates",
    inbox: "/inbox",
    contacts: "/contacts",
    billing: "/billing",
};

const META_BILLING_URL = "https://business.facebook.com/billing_hub/accounts";

const RANGES = [
    { label: "Last 7 Days", days: 7 },
    { label: "Last 30 Days", days: 30 },
    { label: "Last 90 Days", days: 90 },
    { label: "All time", days: 0 },
];

const num = (n: number) => n.toLocaleString("en-IN");

const money = (n: number, currency = "INR") => {
    try {
        return new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: currency || "INR",
            maximumFractionDigits: 2,
        }).format(n);
    } catch {
        return `${currency} ${n.toFixed(2)}`;
    }
};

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
    const [campaigns, setCampaigns] = useState<CampaignResponse[]>([]);
    const [templates, setTemplates] = useState<TemplateResponse[]>([]);
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [categories, setCategories] = useState<CategorySummary[]>([]);
    const [wallet, setWallet] = useState<WalletInfo | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");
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
    const [disconnectingWhatsApp, setDisconnectingWhatsApp] = useState(false);
    useEffect(() => {
        setCurrentTime(Date.now());
    }, []);

    const load = useCallback(async () => {
        setRefreshing(true);

        try {
            const companyId = Number(
                sessionStorage.getItem("companyId")
            );

            if (!companyId || Number.isNaN(companyId)) {
                setError("Company ID not found. Please login again.");
                setLoading(false);
                setRefreshing(false);
                return;
            }

            const [c, t, i, k, w, company] = await Promise.allSettled([
                campaignService.getByCompanyId(companyId),
                templateService.list(),
                inboxService.conversations(),
                categoryInsightService.list(),
                billingService.wallet(companyId),
                companyService.getCompanyById({ id: companyId }),
            ]);

            if (c.status === "fulfilled") {
                setCampaigns(c.value);
            } else {
                console.error("Campaign loading error:", c.reason);
                setCampaigns([]);
            }

            if (t.status === "fulfilled") {
                setTemplates(t.value);
            } else {
                console.error("Template loading error:", t.reason);
            }

            if (i.status === "fulfilled") {
                setConversations(i.value);
            } else {
                console.error("Inbox loading error:", i.reason);
            }

            if (k.status === "fulfilled") {
                setCategories(k.value);
            } else {
                console.error("Category loading error:", k.reason);
            }

            if (w.status === "fulfilled") {
                setWallet(w.value);
            } else {
                console.error("Wallet loading error:", w.reason);
            }

            if (company.status === "fulfilled") {
                const connected =
                    Boolean(company.value.whatsappBusinessAccountId) &&
                    Boolean(company.value.whatsappPhoneNumberId);

                setWhatsappConnected(connected);
            } else {
                console.error("Company loading error:", company.reason);
            }

            const failed = [c, t, i, k, w, company].filter(
                (r) => r.status === "rejected"
            ).length;

            setError(
                failed
                    ? `${failed} of 6 data sources could not be loaded.`
                    : ""
            );
        } catch (err) {
            console.error("Dashboard loading error:", err);
            setError("Unable to load dashboard data.");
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

        if (!companyId || !Number.isFinite(Number(companyId)) || Number(companyId) <= 0) {
            await Swal.fire(
                "Error",
                "Company ID not found. Please login again.",
                "error"
            );
            return;
        }

        try {
            setDisconnectingWhatsApp(true);

            // CompanyService reads companyId from sessionStorage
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

                const wabaId = eventDetails.waba_id || eventDetails.wabaId;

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

            if (!companyId || Number.isNaN(companyId)) {
                signupStartedRef.current = false;

                Swal.fire(
                    "Company Missing",
                    "Company ID was not found. Please login again.",
                    "error"
                );

                return;
            }

            if (!sessionStorage.getItem("access_token")) {
                signupStartedRef.current = false;

                Swal.fire(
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
                    billingCurrency: "INR",
                });

                signupStartedRef.current = false;
                signupRequestStartedRef.current = false;

                setSignupCode("");
                setSignupInfo(null);
                setShowWhatsAppModal(false);

                const creditLineAttached = result?.creditLineAttached === true;
                const direct = result?.billingMode === "META_DIRECT";

                const billingMessage = creditLineAttached
                    ? "Your WhatsApp account is connected to Wadesk's shared Meta credit line. You do not need to add a separate payment method on Meta."
                    : direct
                        ? "Your WhatsApp account is connected, but it is not using Wadesk's credit line. Meta may require a separate payment method."
                        : "Your WhatsApp account is connected, but credit-line attachment has not been confirmed. Please contact support before sending campaigns.";

                await Swal.fire(
                    "WhatsApp Connected!",
                    (result?.message ||
                        "Your WhatsApp Business Account has been connected successfully.") +
                    (direct
                        ? " Add a payment method in your Meta Billing Hub to send template messages."
                        : ""),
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
            (c) => new Date(c.createdAt).getTime() >= since
        );
    }, [campaigns, days, currentTime]);

    const totals = useMemo(() => {
        const sum = (f: (c: CampaignResponse) => number) =>
            inRange.reduce((s, c) => s + (f(c) || 0), 0);

        const sent = sum((c) => c.sent);
        const delivered = sum((c) => c.delivered);
        const failed = sum((c) => c.failed);

        return {
            sent,
            delivered,
            failed,
            read: sum((c) => c.read),
            pending: sum((c) => c.pending),
            deliveryPct: sent ? Math.round((delivered / sent) * 100) : 0,
        };
    }, [inRange]);

    const contacts = useMemo(
        () => categories.reduce((s, c) => s + (c.contactCount || 0), 0),
        [categories]
    );

    const unread = useMemo(
        () => conversations.reduce((s, c) => s + (c.unreadCount || 0), 0),
        [conversations]
    );

    const unreadChats = conversations.filter(
        (c) => c.unreadCount > 0
    ).length;

    const approved = templates.filter((t) => t.status === "APPROVED").length;

    const pendingTpl = templates.filter((t) => t.status === "PENDING").length;

    const recent = useMemo(
        () => [...campaigns].sort((a, b) => b.id - a.id).slice(0, 5),
        [campaigns]
    );

    // Billing state derived from the wallet.
    // WALLET      -> customer pays us; we pay Meta through the shared credit line.
    // META_DIRECT -> customer pays Meta with their own card.
    const billing = useMemo(() => {
        if (!wallet) return null;

        const balance = Number(wallet.balance) || 0;
        const creditLimit = Number(wallet.creditLimit) || 0;
        const threshold = Number(wallet.lowBalanceThreshold) || 0;
        const direct = wallet.billingMode === "META_DIRECT";
        const available = balance + creditLimit;

        return {
            balance,
            creditLimit,
            available,
            direct,
            low: !direct && balance <= threshold,
            paused: !direct && available <= 0,
            currency: wallet.currency || "INR",
        };
    }, [wallet]);

    const stats = [
        {
            title: "Total Contacts",
            value: num(contacts),
            icon: "bi-people",
            type: "green",
            description: `Across ${categories.length} categor${categories.length === 1 ? "y" : "ies"
                }`,
            badge: `${categories.length} categories`,
        },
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
            badge: `${unreadChats} chat${unreadChats === 1 ? "" : "s"}`,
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
                (totals.delivered / (totals.sent + totals.failed)) * 100
            )
            : 0;



    return (
        <>
            <section className="dashboard">
                <div className="dashboard-header">
                    <div>
                        <span className="dashboard-subtitle">OVERVIEW</span>

                        <h1>Dashboard</h1>

                        <p>
                            Welcome back! Here's what's happening with your
                            WhatsApp account.
                        </p>
                    </div>

                    <div className="dashboard-header-actions">
                        {whatsappConnected ? (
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
                        ) : (
                            <button
                                type="button"
                                className="dashboard-connect-whatsapp"
                                onClick={() => setShowWhatsAppModal(true)}
                            >
                                <i className="bi bi-whatsapp"></i>
                                Connect WhatsApp
                            </button>
                        )}

                        <select
                            className="dashboard-date-btn dashboard-range"
                            value={days}
                            onChange={(e) => setDays(Number(e.target.value))}
                        >
                            {RANGES.map((r) => (
                                <option key={r.days} value={r.days}>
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
                                className={`bi bi-arrow-clockwise ${refreshing ? "spin" : ""
                                    }`}
                            ></i>
                        </button>
                    </div>
                </div>

                {error && <div className="dashboard-error">{error}</div>}

                {billing && (
                    <div
                        className={`billing-strip ${billing.paused
                            ? "danger"
                            : billing.low
                                ? "warn"
                                : ""
                            }`}
                    >
                        <div className="billing-strip-icon">
                            <i
                                className={`bi ${billing.direct
                                    ? "bi-credit-card-2-front"
                                    : "bi-wallet2"
                                    }`}
                            ></i>
                        </div>

                        <div className="billing-strip-main">
                            <div className="billing-strip-top">
                                <h3>
                                    {billing.direct
                                        ? "Billing: Meta (your card)"
                                        : "Wallet"}
                                </h3>

                                <span
                                    className={`billing-badge ${billing.direct ? "direct" : "credit"
                                        }`}
                                >
                                    {billing.direct
                                        ? "Billed directly by Meta"
                                        : "Billed via WhatsAppPro credit line"}
                                </span>
                            </div>

                            {billing.direct ? (
                                <p>
                                    Template messages are charged to the payment
                                    method on your Meta account. Your wallet
                                    balance ({money(billing.balance, billing.currency)})
                                    covers WhatsAppPro platform fees only.
                                </p>
                            ) : billing.paused ? (
                                <p>
                                    Sending is paused because your wallet is
                                    empty. Recharge to continue sending
                                    campaigns.
                                </p>
                            ) : billing.low ? (
                                <p>
                                    Your wallet balance is running low.
                                    Recharge soon to avoid interruptions.
                                </p>
                            ) : (
                                <p>
                                    Message charges are deducted from your
                                    wallet. You do not need to add a payment
                                    method on Meta.
                                </p>
                            )}
                        </div>

                        <div className="billing-strip-figures">
                            <div>
                                <span>Balance</span>
                                <strong>
                                    {loading
                                        ? "…"
                                        : money(billing.balance, billing.currency)}
                                </strong>
                            </div>

                            {billing.creditLimit > 0 && (
                                <div>
                                    <span>Credit limit</span>
                                    <strong>
                                        {money(
                                            billing.creditLimit,
                                            billing.currency
                                        )}
                                    </strong>
                                </div>
                            )}

                            {!billing.direct && billing.creditLimit > 0 && (
                                <div>
                                    <span>Available</span>
                                    <strong>
                                        {money(
                                            billing.available,
                                            billing.currency
                                        )}
                                    </strong>
                                </div>
                            )}
                        </div>

                        <div className="billing-strip-actions">
                            <button
                                type="button"
                                className="billing-btn primary"
                                onClick={() => nav.push(ROUTES.billing)}
                            >
                                <i className="bi bi-plus-circle"></i>
                                Recharge
                            </button>

                            {billing.direct && (
                                <a
                                    className="billing-btn"
                                    href={META_BILLING_URL}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    Meta Billing
                                    <i className="bi bi-box-arrow-up-right"></i>
                                </a>
                            )}
                        </div>
                    </div>
                )}

                <div className="dashboard-stats">
                    {stats.map((item) => (
                        <div className="stat-card" key={item.title}>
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

                                <h2>{loading ? "…" : item.value}</h2>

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

                                <p>Create something new for your customers</p>
                            </div>
                        </div>

                        <div className="create-actions">
                            <button
                                className="create-card campaign"
                                onClick={() => nav.push(ROUTES.createCampaign)}
                            >
                                <div className="create-card-icon">
                                    <i className="bi bi-megaphone"></i>
                                </div>

                                <h4>Create Campaign</h4>

                                <p>
                                    Send an approved template to a group of
                                    contacts.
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
                                onClick={() => nav.push(ROUTES.templates)}
                            >
                                <div className="create-card-icon">
                                    <i className="bi bi-file-earmark-plus"></i>
                                </div>

                                <h4>Create Template</h4>

                                <p>
                                    Design a message and submit it to Meta for
                                    approval.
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
                                onClick={() => nav.push(ROUTES.contacts)}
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
                                onClick={() => nav.push(ROUTES.campaigns)}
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
                                onClick={() => nav.push(ROUTES.templates)}
                            >
                                <div className="quick-action-icon purple">
                                    <i className="bi bi-file-earmark-text"></i>
                                </div>

                                <div>
                                    <h4>All Templates</h4>

                                    <p>{templates.length} in your account</p>
                                </div>

                                <i className="bi bi-arrow-up-right action-arrow"></i>
                            </button>

                            <button
                                className="quick-action"
                                onClick={() => nav.push(ROUTES.inbox)}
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
                                onClick={() => nav.push(ROUTES.campaigns)}
                            >
                                View All <i className="bi bi-arrow-right"></i>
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
                                                No campaigns yet. Create your
                                                first campaign above.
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

                                                    <strong>{item.name}</strong>
                                                </div>
                                            </td>

                                            <td>{item.templateName}</td>

                                            <td>{fmtDate(item.createdAt)}</td>

                                            <td>
                                                {num(item.sent)} /{" "}
                                                {num(item.total)}
                                            </td>

                                            <td>
                                                <span
                                                    className={`activity-status ${item.status ===
                                                        "COMPLETED"
                                                        ? "completed"
                                                        : item.status ===
                                                            "FAILED"
                                                            ? "failed"
                                                            : "progress"
                                                        }`}
                                                >
                                                    {item.status === "COMPLETED"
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

                                <strong>{num(totals.delivered)}</strong>
                            </div>

                            <div>
                                <span>
                                    <i className="legend-dot failed-dot"></i>{" "}
                                    Failed ({failedPct}%)
                                </span>

                                <strong>{num(totals.failed)}</strong>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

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
                            onClick={() => setShowWhatsAppModal(false)}
                            disabled={connectingWhatsApp}
                            aria-label="Close"
                        >
                            <i className="bi bi-x-lg"></i>
                        </button>

                        <div className="whatsapp-modal-logo">
                            <i className="bi bi-whatsapp"></i>
                        </div>

                        <h2 id="whatsapp-modal-title">Connect your WhatsApp</h2>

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

                            <div>
                                <i className="bi bi-check-circle-fill"></i>
                                Pay through your WhatsAppPro wallet, with no
                                card needed on Meta
                            </div>
                        </div>

                        <button
                            type="button"
                            className="whatsapp-facebook-login"
                            onClick={launchWhatsAppSignup}
                            disabled={!metaSdkReady || connectingWhatsApp}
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