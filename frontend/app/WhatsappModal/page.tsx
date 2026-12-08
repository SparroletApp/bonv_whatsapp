
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Swal from "sweetalert2";
import embeddedSignupService from "@/app/apiservice/embeddedsignupservice";
import "./whatsappmodal.css";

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

interface WhatsAppModalProps {
    onClose: () => void;
    onConnected: () => void;
}

function WhatsAppModal({
    onClose,
    onConnected,
}: WhatsAppModalProps) {
    const [metaSdkReady, setMetaSdkReady] = useState(false);
    const [connectingWhatsApp, setConnectingWhatsApp] = useState(false);

    const [signupCode, setSignupCode] = useState("");
    const [signupInfo, setSignupInfo] =
        useState<WhatsAppSignupInfo | null>(null);

    const signupStartedRef = useRef(false);
    const signupRequestStartedRef = useRef(false);
    const onConnectedRef = useRef(onConnected);

    useEffect(() => {
        onConnectedRef.current = onConnected;
    }, [onConnected]);

    // Load and initialize Facebook SDK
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
                console.error("Facebook SDK is unavailable.");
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
                Swal.fire(
                    "Facebook SDK Error",
                    "Unable to load Facebook SDK. Please refresh the page.",
                    "error"
                );
            };

            document.body.appendChild(script);
        } else if (window.FB) {
            initializeFacebookSdk();
        }
    }, []);

    // Receive Embedded Signup events from Meta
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
                const details = messageData.data || {};

                const wabaId =
                    details.waba_id || details.wabaId;

                const phoneNumberId =
                    details.phone_number_id || details.phoneNumberId;

                if (!wabaId || !phoneNumberId) {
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

    // Start Meta Embedded Signup
    const launchWhatsAppSignup = useCallback(() => {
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
                    if (!signupStartedRef.current) return;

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
    }, [metaSdkReady]);

    // Send signup details to your backend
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

                await Swal.fire(
                    "WhatsApp Connected!",
                    result?.message ||
                    "Your WhatsApp Business Account has been connected successfully.",
                    "success"
                );

                onConnectedRef.current();
                onClose();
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
    }, [signupCode, signupInfo, onClose]);

    const handleClose = () => {
        if (connectingWhatsApp) return;

        signupStartedRef.current = false;
        signupRequestStartedRef.current = false;
        setSignupCode("");
        setSignupInfo(null);
        onClose();
    };

    return (
        <div
            className="whatsapp-modal-overlay"
            onClick={handleClose}
        >
            <div
                className="whatsapp-connect-modal"
                onClick={(event) => event.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-labelledby="whatsapp-modal-title"
            >
                <button
                    type="button"
                    className="whatsapp-modal-close"
                    onClick={handleClose}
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
                    Connect your WhatsApp Business Account to send campaigns,
                    manage conversations and communicate with your customers
                    directly from WhatsAppPro.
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
                        Manage your WhatsApp Business Account directly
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
    );
}

export default WhatsAppModal;
