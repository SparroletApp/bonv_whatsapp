
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Swal from "sweetalert2";

import featuresService, {
    FeaturesResponseDto,
    FeaturesUpdateRequestDto,
} from "@/app/apiservice/featuresservice";

import "./edit-features.css";

const fields = [
    { key: "userLimit", count: "userCount", label: "Users", icon: "bi-people" },
    { key: "contactLimit", count: "contactCount", label: "Contacts", icon: "bi-person-lines-fill" },
    { key: "tagLimit", count: "tagCount", label: "Tags", icon: "bi-tags" },
    { key: "botFlowLimit", count: "botFlowCount", label: "Bot Flows", icon: "bi-diagram-3" },
    { key: "botReplyLimit", count: "botReplyCount", label: "Bot Replies", icon: "bi-robot" },
    { key: "messageLimit", count: "messageCount", label: "WhatsApp Messages", icon: "bi-chat-dots" },
    { key: "campaignLimit", count: "campaignCount", label: "Campaigns", icon: "bi-megaphone" },
    { key: "templateLimit", count: "templateCount", label: "Templates", icon: "bi-file-earmark-text" },
] as const;

function EditFeatures() {
    const router = useRouter();

    const [features, setFeatures] = useState<FeaturesResponseDto | null>(null);
    const [limits, setLimits] = useState<FeaturesUpdateRequestDto>({});
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const loadFeatures = useCallback(async () => {
        try {
            const companyId = Number(sessionStorage.getItem("companyId"));

            if (!companyId) {
                throw new Error("Company ID not found. Please login again.");
            }

            const response = await featuresService.getFeatures(companyId);

            setFeatures(response);

            setLimits({
                userLimit: response.userLimit,
                contactLimit: response.contactLimit,
                tagLimit: response.tagLimit,
                botFlowLimit: response.botFlowLimit,
                botReplyLimit: response.botReplyLimit,
                messageLimit: response.messageLimit,
                campaignLimit: response.campaignLimit,
                templateLimit: response.templateLimit,
            });
        } catch (error: any) {
            console.error(error);

            Swal.fire(
                "Error",
                error.response?.data?.message ||
                error.message ||
                "Unable to load feature settings.",
                "error"
            );
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadFeatures();
    }, [loadFeatures]);

    const handleLimitChange = (
        key: keyof FeaturesUpdateRequestDto,
        value: string
    ) => {
        setLimits(prev => ({
            ...prev,
            [key]: value === "" ? 0 : Math.max(0, Number(value)),
        }));
    };

    const handleUnlimitedChange = (
        key: keyof FeaturesUpdateRequestDto,
        checked: boolean
    ) => {
        const defaults: FeaturesUpdateRequestDto = {
            userLimit: 1,
            contactLimit: 1000,
            tagLimit: 20,
            botFlowLimit: 5,
            botReplyLimit: 1000,
            messageLimit: 10000,
            campaignLimit: 10,
            templateLimit: 10,
        };

        setLimits(prev => ({
            ...prev,
            [key]: checked ? -1 : defaults[key],
        }));
    };

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();

        try {
            setSaving(true);

            const companyId = Number(sessionStorage.getItem("companyId"));

            if (!companyId) {
                throw new Error("Company ID not found. Please login again.");
            }

            await featuresService.updateLimits(companyId, limits);

            await Swal.fire(
                "Updated!",
                "Feature limits updated successfully.",
                "success"
            );

            router.push("/features");
        } catch (error: any) {
            console.error(error);

            Swal.fire(
                "Error",
                error.response?.data?.message ||
                error.message ||
                "Unable to update features.",
                "error"
            );
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="edit-features-loading">
                <div className="spinner-border" />
                <p>Loading feature settings...</p>
            </div>
        );
    }

    if (!features) {
        return (
            <div className="edit-features-page">
                <div className="edit-features-empty">
                    <i className="bi bi-exclamation-circle" />
                    <h5>Feature configuration not found</h5>
                    <button
                        className="features-save-btn"
                        onClick={() => router.push("/features/create")}
                    >
                        Create Features
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="edit-features-page">

            <div className="edit-features-header">
                <div>
                    <h2>Edit Features</h2>
                    <p>Manage company feature limits and access.</p>
                </div>

                <button
                    type="button"
                    className="edit-features-back"
                    onClick={() => router.push("/features")}
                >
                    <i className="bi bi-arrow-left" /> Back
                </button>
            </div>

            <div className="edit-features-company">
                <div>
                    <span>Company ID</span>
                    <h5>{features.companyId}</h5>
                </div>

                <div>
                    <span>Feature Configuration ID</span>
                    <h5>{features.id}</h5>
                </div>
            </div>

            <form onSubmit={handleSubmit}>
                <div className="edit-features-card">

                    <div className="edit-features-card-heading">
                        <h5>Feature Limits</h5>
                        <p>Current usage is displayed below each feature.</p>
                    </div>

                    <div className="edit-features-grid">
                        {fields.map(field => {
                            const unlimited = limits[field.key] === -1;
                            const count = features[field.count];

                            return (
                                <div className="edit-feature-field" key={field.key}>
                                    <label>
                                        <i className={`bi ${field.icon}`} />
                                        {field.label} Limit
                                    </label>

                                    <input
                                        type="number"
                                        min="0"
                                        value={unlimited ? "" : (limits[field.key] ?? 0)}
                                        disabled={unlimited}
                                        required={!unlimited}
                                        onChange={e =>
                                            handleLimitChange(
                                                field.key,
                                                e.target.value
                                            )
                                        }
                                    />

                                    <div className="edit-feature-usage">
                                        Current usage:
                                        <strong>{count.toLocaleString()}</strong>
                                    </div>

                                    <label className="edit-unlimited-checkbox">
                                        <input
                                            type="checkbox"
                                            checked={unlimited}
                                            onChange={e =>
                                                handleUnlimitedChange(
                                                    field.key,
                                                    e.target.checked
                                                )
                                            }
                                        />
                                        Unlimited
                                    </label>
                                </div>
                            );
                        })}
                    </div>

                    <div className="edit-features-note">
                        <i className="bi bi-info-circle" />
                        Setting a limit below the current usage will not delete
                        existing records, but new usage will be blocked until
                        usage falls below the limit.
                    </div>

                    <div className="edit-features-actions">
                        <button
                            type="button"
                            className="edit-features-cancel"
                            onClick={() => router.back()}
                        >
                            Cancel
                        </button>

                        <button
                            type="submit"
                            className="edit-features-save"
                            disabled={saving}
                        >
                            {saving ? (
                                <>
                                    <span className="spinner-border spinner-border-sm" />
                                    Saving...
                                </>
                            ) : (
                                <>
                                    <i className="bi bi-check-lg" />
                                    Save Changes
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </form>
        </div>
    );
}

export default EditFeatures;
