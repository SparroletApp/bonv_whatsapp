
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Swal from "sweetalert2";

import featuresService, {
    FeaturesResponseDto,
} from "@/app/apiservice/featuresservice";

import "./features.css";

const featureLabels = [
    { key: "user", label: "Users", icon: "bi-people" },
    { key: "contact", label: "Contacts", icon: "bi-person-lines-fill" },
    { key: "tag", label: "Tags", icon: "bi-tags" },
    { key: "botFlow", label: "Bot Flows", icon: "bi-diagram-3" },
    { key: "botReply", label: "Bot Replies", icon: "bi-robot" },
    { key: "message", label: "WhatsApp Messages", icon: "bi-chat-dots" },
    { key: "campaign", label: "Campaigns", icon: "bi-megaphone" },
    { key: "template", label: "Templates", icon: "bi-file-earmark-text" },
] as const;

function Features() {
    const router = useRouter();

    const [features, setFeatures] = useState<FeaturesResponseDto | null>(null);
    const [loading, setLoading] = useState(true);

    const loadFeatures = useCallback(async () => {
        try {
            const companyId = Number(sessionStorage.getItem("companyId"));

            if (!companyId) {
                throw new Error("Company ID not found. Please login again.");
            }

            const response = await featuresService.getFeatures(companyId);
            setFeatures(response);
        } catch (error: any) {
            console.error(error);

            Swal.fire(
                "Error",
                error.response?.data?.message ||
                error.message ||
                "Unable to load features",
                "error"
            );
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadFeatures();
    }, [loadFeatures]);

    const getValue = (key: string) => {
        if (!features) return { count: 0, limit: 0 };

        const countKey = `${key}Count` as keyof FeaturesResponseDto;
        const limitKey = `${key}Limit` as keyof FeaturesResponseDto;

        return {
            count: Number(features[countKey]),
            limit: Number(features[limitKey]),
        };
    };

    const getPercentage = (count: number, limit: number) => {
        if (limit === -1) return 0;
        if (limit === 0) return 0;
        return Math.min((count / limit) * 100, 100);
    };

    if (loading) {
        return (
            <div className="features-loading">
                <div className="spinner-border" role="status" />
                <p>Loading features...</p>
            </div>
        );
    }

    if (!features) {
        return (
            <div className="features-page">
                <div className="features-empty">
                    <i className="bi bi-box-seam" />
                    <h5>No Features Configured</h5>
                    <p>Create a feature configuration for this company.</p>
                    <button
                        className="features-primary-btn"
                        onClick={() => router.push("/features/create")}
                    >
                        <i className="bi bi-plus-lg" /> Create Features
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="features-page">

            <div className="features-header">
                <div>
                    <h2>Company Features</h2>
                    <p>Monitor feature limits and usage.</p>
                </div>

                <button
                    className="features-primary-btn"
                    onClick={() => router.push("/features/edit")}
                >
                    <i className="bi bi-pencil-square" />
                    Edit Features
                </button>
            </div>

            <div className="features-summary">
                <div className="features-summary-card">
                    <span>Total Features</span>
                    <h3>{featureLabels.length}</h3>
                </div>

                <div className="features-summary-card">
                    <span>Unlimited Features</span>
                    <h3>
                        {featureLabels.filter(
                            item => getValue(item.key).limit === -1
                        ).length}
                    </h3>
                </div>

                <div className="features-summary-card">
                    <span>Company ID</span>
                    <h3>{features.companyId}</h3>
                </div>
            </div>

            <div className="features-grid">
                {featureLabels.map((item) => {
                    const { count, limit } = getValue(item.key);
                    const unlimited = limit === -1;
                    const percentage = getPercentage(count, limit);

                    return (
                        <div className="feature-card" key={item.key}>
                            <div className="feature-card-header">
                                <div className="feature-icon">
                                    <i className={`bi ${item.icon}`} />
                                </div>

                                {unlimited ? (
                                    <span className="feature-unlimited">
                                        Unlimited
                                    </span>
                                ) : (
                                    <span className="feature-limited">
                                        Limited
                                    </span>
                                )}
                            </div>

                            <h5>{item.label}</h5>

                            <div className="feature-usage">
                                <strong>{count.toLocaleString()}</strong>
                                <span>
                                    / {unlimited
                                        ? "Unlimited"
                                        : limit.toLocaleString()}
                                </span>
                            </div>

                            <div className="feature-progress">
                                <div
                                    className="feature-progress-bar"
                                    style={{
                                        width: unlimited ? "100%" : `${percentage}%`,
                                    }}
                                />
                            </div>

                            <div className="feature-footer">
                                <span>Current usage</span>
                                <strong>
                                    {unlimited
                                        ? "No limit"
                                        : `${percentage.toFixed(0)}%`}
                                </strong>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export default Features;
