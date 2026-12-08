
"use client";

import { useState } from "react";
import axios from "axios";
import Swal from "sweetalert2";
import tourConnectService from "@/app/apiservice/tourconnectservice";
import "./tour-login.css";

interface TourLoginProps {
    onClose: () => void;
}

interface TmsLoginResponse {
    message: string;
    token: string;
    user: {
        companyId: number | null;
        companyName: string | null;
        createdAt: string;
        email: string;
        id: number;
        name: string;
        phone: string;
        role: string;
        status: boolean;
    };
}

interface ApiErrorResponse {
    message?: string;
    error?: string;
}

export default function TourLogin({ onClose }: TourLoginProps) {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    const getErrorMessage = (error: unknown): string => {
        if (axios.isAxiosError<ApiErrorResponse>(error)) {
            const responseData = error.response?.data;

            if (typeof responseData === "string") {
                return responseData;
            }

            if (responseData?.message) {
                return responseData.message;
            }

            if (responseData?.error) {
                return responseData.error;
            }

            if (error.response?.status) {
                return `Request failed with status ${error.response.status}. Please try again.`;
            }

            return error.message || "Unable to connect to the server.";
        }

        if (error instanceof Error) {
            return error.message;
        }

        return "Something went wrong. Please try again.";
    };

    const handleLogin = async (
        e: React.FormEvent<HTMLFormElement>
    ) => {
        e.preventDefault();

        if (!email.trim() || !password.trim()) {
            await Swal.fire({
                icon: "warning",
                title: "Required Fields",
                text: "Please enter your email and password.",
                confirmButtonColor: "#064e45",
            });

            return;
        }

        setLoading(true);

        try {
            const appCompanyId = Number(
                sessionStorage.getItem("companyId")
            );

            if (
                !Number.isInteger(appCompanyId) ||
                appCompanyId <= 0
            ) {
                throw new Error(
                    "WhatsAppPro company ID not found. Please login again."
                );
            }

            const response = await axios.post<TmsLoginResponse>(
                "https://tmsapi.rayloop.com/api/user/login",
                {
                    email: email.trim(),
                    password,
                },
                {
                    headers: {
                        "Content-Type": "application/json",
                    },
                    timeout: 30000,
                }
            );

            const data = response.data;

            if (!data.token || !data.user) {
                throw new Error(
                    "Invalid login response received from TMS."
                );
            }

            if (!data.user.status) {
                throw new Error(
                    "Your TMS account is inactive. Please contact the administrator."
                );
            }

            sessionStorage.setItem(
                "tms_access_token",
                data.token
            );

            sessionStorage.setItem(
                "tms_user",
                JSON.stringify(data.user)
            );

            sessionStorage.setItem(
                "tms_connected",
                "false"
            );

            const companyTourId = data.user.companyId;

            if (
                companyTourId !== null &&
                Number.isInteger(Number(companyTourId)) &&
                Number(companyTourId) > 0
            ) {
                sessionStorage.setItem(
                    "tmsCompanyId",
                    String(companyTourId)
                );

                await tourConnectService.create({
                    companyId: appCompanyId,
                    companyTourId: Number(companyTourId),
                });

                sessionStorage.setItem(
                    "tms_connected",
                    "true"
                );

                setLoading(false);

                await Swal.fire({
                    icon: "success",
                    title: "Connected Successfully",
                    text: `${data.user.companyName || "TMS company"
                        } has been connected successfully.`,
                    timer: 1800,
                    showConfirmButton: false,
                });

                onClose();
                return;
            }

            sessionStorage.removeItem("tmsCompanyId");

            setLoading(false);

            await Swal.fire({
                icon: "info",
                title: "TMS Login Successful",
                text: `Your TMS account (${data.user.name}) was authenticated successfully, but no company is assigned to your account. Please assign a company to continue.`,
                confirmButtonText: "OK",
                confirmButtonColor: "#064e45",
            });

        } catch (error: unknown) {
            console.error("TMS Login Error:", error);

            const message = getErrorMessage(error);

            // Stop the connecting state before showing SweetAlert
            setLoading(false);

            await Swal.fire({
                icon: "error",
                title: "Login Failed",
                text: message,
                confirmButtonText: "OK",
                confirmButtonColor: "#064e45",
                allowOutsideClick: false,
                allowEscapeKey: true,
            });

        } finally {
            setLoading(false);
        }
    };

    return (
        <div
            className="tour-login-overlay"
            onClick={() => {
                if (!loading) onClose();
            }}
        >
            <div
                className="tour-login-modal"
                onClick={(e) => e.stopPropagation()}
            >
                <button
                    type="button"
                    className="tour-login-close"
                    onClick={onClose}
                    disabled={loading}
                >
                    <i className="bi bi-x-lg"></i>
                </button>

                <div className="tour-login-right">
                    <div className="tour-login-form-header">
                        <span className="tour-login-tag">
                            TMS INTEGRATION
                        </span>

                        <h2>Welcome Back</h2>

                        <p>
                            Login with your Tour Management
                            account credentials.
                        </p>
                    </div>

                    <form onSubmit={handleLogin}>
                        <div className="tour-login-field">
                            <label>Email Address</label>

                            <div className="tour-login-input-wrap">
                                <i className="bi bi-envelope"></i>

                                <input
                                    type="email"
                                    placeholder="Enter your email"
                                    value={email}
                                    onChange={(e) =>
                                        setEmail(e.target.value)
                                    }
                                    required
                                    disabled={loading}
                                />
                            </div>
                        </div>

                        <div className="tour-login-field">
                            <label>Password</label>

                            <div className="tour-login-input-wrap">
                                <i className="bi bi-lock"></i>

                                <input
                                    type={
                                        showPassword
                                            ? "text"
                                            : "password"
                                    }
                                    placeholder="Enter your password"
                                    value={password}
                                    onChange={(e) =>
                                        setPassword(e.target.value)
                                    }
                                    required
                                    disabled={loading}
                                />

                                <button
                                    type="button"
                                    className="tour-login-password-toggle"
                                    onClick={() =>
                                        setShowPassword(!showPassword)
                                    }
                                    disabled={loading}
                                >
                                    <i
                                        className={
                                            showPassword
                                                ? "bi bi-eye-slash"
                                                : "bi bi-eye"
                                        }
                                    ></i>
                                </button>
                            </div>
                        </div>

                        <button
                            type="submit"
                            className="tour-login-submit"
                            disabled={loading}
                        >
                            {loading ? (
                                <>
                                    <span className="tour-login-spinner"></span>
                                    Connecting...
                                </>
                            ) : (
                                <>
                                    Connect Account
                                    <i className="bi bi-arrow-right"></i>
                                </>
                            )}
                        </button>
                    </form>

                    <div className="tour-login-security">
                        <i className="bi bi-shield-check"></i>
                        Your account credentials are securely
                        transmitted.
                    </div>
                </div>
            </div>
        </div>
    );
}
