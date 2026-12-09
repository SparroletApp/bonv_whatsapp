
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import "./edit-plans.css";
import plansService, { type PlanResponseDto } from "@/app/apiservice/planservice";
import { getErrorMessage } from "@/app/component/errorMessage";
import PlanForm, { PlanFormValues } from "../planform/page";

function EditPlans() {
    const router = useRouter();

    const [planId, setPlanId] = useState<number | null>(null);
    const [plan, setPlan] = useState<PlanResponseDto | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        const storedId = localStorage.getItem("plans_edit_id");
        const id = Number(storedId);

        if (!storedId || !Number.isInteger(id) || id <= 0) {
            setError("Invalid plan id. Please select a plan again.");
            setLoading(false);
            return;
        }

        setPlanId(id);

        plansService
            .getById(id)
            .then((res) => setPlan(res))
            .catch((err) =>
                setError(getErrorMessage(err, "Failed to load the plan"))
            )
            .finally(() => setLoading(false));
    }, []);

    const handleSubmit = async (values: PlanFormValues) => {
        if (!planId) return;

        try {
            await plansService.update(planId, {
                planName: values.planName,
                price: values.price,
                durationInDays: values.durationInDays,
                features: values.features,
                active: values.active,

                userLimit: values.userLimit,
                contactLimit: values.contactLimit,
                tagLimit: values.tagLimit,
                botFlowLimit: values.botFlowLimit,
                botReplyLimit: values.botReplyLimit,
                messageLimit: values.messageLimit,
                campaignLimit: values.campaignLimit,
                templateLimit: values.templateLimit,
            });

            localStorage.removeItem("plans_edit_id");
            router.push("/super-admin/plans");
        } catch (err) {
            setError(getErrorMessage(err, "Failed to update the plan"));
        }
    };

    return (
        <div className="bl-page edit-plans-page">
            <div className="bl-header">
                <div>
                    <h1 className="bl-title">Edit plan</h1>
                    <p className="bl-subtitle">
                        Changes apply to new purchases only. Existing subscriptions keep the price they paid.
                    </p>
                </div>
            </div>

            {loading && <div className="bl-empty">Loading plan...</div>}

            {error && <div className="bl-alert bl-alert-error">{error}</div>}

            {plan && (
                <PlanForm
                    initial={{
                        planName: plan.planName,
                        price: plan.price,
                        durationInDays: plan.durationInDays,
                        features: plan.features ?? [],
                        active: plan.active,

                        userLimit: plan.userLimit,
                        contactLimit: plan.contactLimit,
                        tagLimit: plan.tagLimit,
                        botFlowLimit: plan.botFlowLimit,
                        botReplyLimit: plan.botReplyLimit,
                        messageLimit: plan.messageLimit,
                        campaignLimit: plan.campaignLimit,
                        templateLimit: plan.templateLimit,
                    }}
                    showActive
                    submitLabel="Save changes"
                    onSubmit={handleSubmit}
                    onCancel={() => router.push("/super-admin/plans")}
                />
            )}
        </div>
    );
}

export default EditPlans;
