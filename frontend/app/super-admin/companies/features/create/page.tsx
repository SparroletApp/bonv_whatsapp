
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Swal from "sweetalert2";

import featuresService, {
    FeaturesUpdateRequestDto,
} from "@/app/apiservice/featuresservice";

import "./create-features.css";

const initialLimits: FeaturesUpdateRequestDto = {
    userLimit: 1,
    contactLimit: 1000,
    tagLimit: 20,
    botFlowLimit: 5,
    botReplyLimit: 1000,
    messageLimit: 10000,
    campaignLimit: 10,
    templateLimit: 10,
};

const fields = [
    { key: "userLimit", label: "Users", icon: "bi-people" },
    { key: "contactLimit", label: "Contacts", icon: "bi-person-lines-fill" },
    { key: "tagLimit", label: "Tags", icon: "bi-tags" },
    { key: "botFlowLimit", label: "Bot Flows", icon: "bi-diagram-3" },
    { key: "botReplyLimit", label: "Bot Replies", icon: "bi-robot" },
    { key: "messageLimit", label: "WhatsApp Messages", icon: "bi-chat-dots" },
    { key: "campaignLimit", label: "Campaigns", icon: "bi-megaphone" },
    { key: "templateLimit", label: "Templates", icon: "bi-file-earmark-text" },
] as const;

function CreateFeatures() {
    const router = useRouter();

    const [limits, setLimits] = useState(initialLimits);
    const [loading, setLoading] = useState(false);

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
        setLimits(prev => ({
            ...prev,
            [key]: checked ? -1 : initialLimits[key],
        }));
    };

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();

        try {
            setLoading(true);

            const companyId = Number(sessionStorage.getItem("companyId"));

            if (!companyId) {
                throw new Error("Company ID not found. Please login again.");
            }

            await featuresService.createFeatures(companyId);

            await featuresService.updateLimits(companyId, limits);

            await Swal.fire(
                "Success",
                "Company features created successfully.",
                "success"
            );

            router.push("/features");
        } catch (error: any) {
            console.error(error);

            Swal.fire(
                "Error",
                error.response?.data?.message ||
                error.message ||
                "Unable to create features.",
                "error"
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="create-features-page">

            <div className="create-features-header">
                <div>
                    <h2>Create Features</h2>
                    <p>Configure feature limits for your company.</p>
                </div>

                <button
                    type="button"
                    className="features-back-btn"
                    onClick={() => router.push("/features")}
                >
                    <i className="bi bi-arrow-left" /> Back
                </button>
            </div>

            <form onSubmit={handleSubmit}>
                <div className="create-features-card">

                    <div className="create-features-card-heading">
                        <div>
                            <h5>Feature Configuration</h5>
                            <p>Set limits or enable unlimited access.</p>
                        </div>
                    </div>

                    <div className="create-features-grid">
                        {fields.map(field => {
                            const unlimited = limits[field.key] === -1;

                            return (
                                <div className="create-feature-field" key={field.key}>
                                    <label>
                                        <i className={`bi ${field.icon}`} />
                                        {field.label} Limit
                                    </label>

                                    <input
                                        type="number"
                                        min="0"
                                        value={unlimited ? "" : limits[field.key]}
                                        disabled={unlimited}
                                        onChange={e =>
                                            handleLimitChange(
                                                field.key,
                                                e.target.value
                                            )
                                        }
                                        required={!unlimited}
                                        placeholder="Enter limit"
                                    />

                                    <label className="unlimited-checkbox">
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

                    <div className="create-features-note">
                        <i className="bi bi-info-circle" />
                        Use Unlimited to allow unlimited usage. Internally, this
                        is saved as -1.
                    </div>

                    <div className="create-features-actions">
                        <button
                            type="button"
                            className="features-cancel-btn"
                            onClick={() => router.back()}
                        >
                            Cancel
                        </button>

                        <button
                            type="submit"
                            className="features-save-btn"
                            disabled={loading}
                        >
                            {loading ? (
                                <>
                                    <span className="spinner-border spinner-border-sm" />
                                    Creating...
                                </>
                            ) : (
                                <>
                                    <i className="bi bi-check-lg" />
                                    Create Features
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </form>
        </div>
    );
}

export default CreateFeatures;
