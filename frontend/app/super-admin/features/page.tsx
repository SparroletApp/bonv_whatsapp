
"use client";

import { useCallback, useEffect, useState } from "react";
import Swal from "sweetalert2";



import "./features.css";
import featuresService, { FeaturesResponseDto } from "@/app/apiservice/featuresservice";
import { useRouter } from "next/navigation";

interface FeatureConfig {
    name: string;
    count: number;
    limit: number;
}

function Features() {
    const [features, setFeatures] = useState<FeaturesResponseDto | null>(null);
    const [loading, setLoading] = useState(true);
    const router = useRouter();
    const [refreshing, setRefreshing] = useState(false);
    const loadFeatures = useCallback(async (refresh = false) => {
        const companyId = Number(sessionStorage.getItem("companyId"));

        if (!companyId || Number.isNaN(companyId)) {
            setLoading(false);
            return;
        }

        try {
            refresh ? setRefreshing(true) : setLoading(true);

            const response = await featuresService.getFeatures(companyId);

            setFeatures(response);
        } catch (error: any) {
            Swal.fire({
                icon: "error",
                title: "Error",
                text:
                    error?.response?.data?.message ||
                    error?.message ||
                    "Unable to load features.",
            });
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        loadFeatures();
    }, [loadFeatures]);

    const featureList: FeatureConfig[] = features
        ? Object.keys(features)
            .filter((key) => key.endsWith("Limit"))
            .map((limitKey) => {
                const prefix = limitKey.substring(
                    0,
                    limitKey.length - "Limit".length
                );

                const countKey = `${prefix}Count`;

                return {
                    name: prefix
                        .replace(/([A-Z])/g, " $1")
                        .replace(/^./, (char) => char.toUpperCase()),

                    count: Number(
                        features[countKey as keyof FeaturesResponseDto] ?? 0
                    ),

                    limit: Number(
                        features[limitKey as keyof FeaturesResponseDto] ?? 0
                    ),
                };
            })
        : [];

    const getPercentage = (count: number, limit: number) => {
        if (limit === -1) return 0;
        if (limit <= 0) return count > 0 ? 100 : 0;

        return Math.min((count / limit) * 100, 100);
    };

    const formatNumber = (value: number) =>
        new Intl.NumberFormat("en-IN").format(value);

    const getStatus = (percentage: number) => {
        if (percentage >= 100) {
            return { label: "Limit Reached", className: "exceeded" };
        }

        if (percentage >= 80) {
            return { label: "Almost Full", className: "warning" };
        }

        return { label: "Active", className: "active" };
    };

    if (loading) {
        return (
            <div className="features-page">
                <div className="features-loading">
                    <div className="spinner-border" />
                    <p>Loading features...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="features-page">

            <div className="features-header">
                <div>
                    <h2>Features & Usage</h2>
                    <p>Monitor your company's feature limits and usage.</p>
                </div>

                <div className="features-header-actions">
                    <button
                        className="features-create-btn"
                        onClick={() => router.push("/super-admin/features/create")}
                    >
                        <i className="bi bi-plus-circle" />
                        Create Features
                    </button>

                    <button
                        className="features-refresh-btn"
                        onClick={() => loadFeatures(true)}
                        disabled={refreshing}
                    >
                        <i className={`bi bi-arrow-clockwise ${refreshing ? "features-spin" : ""}`} />
                        {refreshing ? "Refreshing..." : "Refresh"}
                    </button>
                </div>
            </div>
            {!features ? (
                <div className="features-empty">
                    <i className="bi bi-exclamation-circle" />
                    <h4>No Features Found</h4>
                    <p>No feature configuration found for this company.</p>
                </div>
            ) : (
                <>
                    <div className="features-summary">
                        <div className="features-summary-card">
                            <div className="features-summary-icon">
                                <i className="bi bi-grid" />
                            </div>
                            <div>
                                <span>Total Features</span>
                                <h3>{featureList.length}</h3>
                            </div>
                        </div>

                        <div className="features-summary-card">
                            <div className="features-summary-icon">
                                <i className="bi bi-infinity" />
                            </div>
                            <div>
                                <span>Unlimited Features</span>
                                <h3>
                                    {featureList.filter(
                                        (item) => item.limit === -1
                                    ).length}
                                </h3>
                            </div>
                        </div>

                        <div className="features-summary-card">
                            <div className="features-summary-icon">
                                <i className="bi bi-building" />
                            </div>
                            <div>
                                <span>Company ID</span>
                                <h3>{features.companyId}</h3>
                            </div>
                        </div>
                    </div>

                    <div className="features-section-heading">
                        <h4>Feature Usage</h4>
                        <p>Current usage against your assigned limits.</p>
                    </div>

                    <div className="features-grid">
                        {featureList.map((item) => {
                            const unlimited = item.limit === -1;

                            const percentage = getPercentage(
                                item.count,
                                item.limit
                            );

                            const status = getStatus(percentage);

                            return (
                                <div className="feature-card" key={item.name}>

                                    <div className="feature-card-top">
                                        <div className="feature-icon">
                                            <i className="bi bi-bar-chart-line" />
                                        </div>

                                        <span className={`feature-status ${unlimited ? "unlimited" : status.className
                                            }`}>
                                            {unlimited ? "Unlimited" : status.label}
                                        </span>
                                    </div>

                                    <h5>{item.name}</h5>

                                    <p className="feature-description">
                                        Manage your {item.name.toLowerCase()} usage.
                                    </p>

                                    <div className="feature-usage-info">
                                        <div>
                                            <span>Current Usage</span>
                                            <strong>{formatNumber(item.count)}</strong>
                                        </div>

                                        <div className="text-end">
                                            <span>Maximum Limit</span>
                                            <strong>
                                                {unlimited
                                                    ? "Unlimited"
                                                    : formatNumber(item.limit)}
                                            </strong>
                                        </div>
                                    </div>

                                    {unlimited ? (
                                        <div className="feature-unlimited-bar">
                                            <i className="bi bi-infinity" />
                                            No usage restriction
                                        </div>
                                    ) : (
                                        <>
                                            <div className="feature-progress">
                                                <div
                                                    className={`feature-progress-fill ${percentage >= 100
                                                            ? "danger"
                                                            : percentage >= 80
                                                                ? "warning"
                                                                : "success"
                                                        }`}
                                                    style={{
                                                        width: `${percentage}%`,
                                                    }}
                                                />
                                            </div>

                                            <div className="feature-footer">
                                                <span>
                                                    {percentage.toFixed(1)}% Used
                                                </span>

                                                <span>
                                                    {formatNumber(
                                                        Math.max(
                                                            item.limit - item.count,
                                                            0
                                                        )
                                                    )} Remaining
                                                </span>
                                            </div>
                                        </>
                                    )}
                                </div>
                            );
                        })}
                    </div>

                    <div className="features-updated">
                        <i className="bi bi-clock-history" />
                        Last Updated:{" "}
                        {features.updatedAt
                            ? new Date(features.updatedAt).toLocaleString("en-IN")
                            : "N/A"}
                    </div>
                </>
            )}
        </div>
    );
}

export default Features;
