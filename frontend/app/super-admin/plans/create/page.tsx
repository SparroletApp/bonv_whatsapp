
"use client";

import { useRouter } from "next/navigation";
import Swal from "sweetalert2";
import "./create-plans.css";
import plansService from "@/app/apiservice/planservice";
import PlanForm, { PlanFormValues } from "../planform/page";

function CreatePlans() {
    const router = useRouter();

    const Toast = Swal.mixin({
        toast: true,
        position: "top-end",
        showConfirmButton: false,
        timer: 3000,
        timerProgressBar: true,
    });

    const handleSubmit = async (values: PlanFormValues) => {
        try {
            await plansService.create({
                planName: values.planName,
                price: values.price,
                durationInDays: values.durationInDays,
                features: values.features,
                userLimit: values.userLimit,
                contactLimit: values.contactLimit,
                tagLimit: values.tagLimit,
                botFlowLimit: values.botFlowLimit,
                messageLimit: values.messageLimit,
                campaignLimit: values.campaignLimit,
                templateLimit: values.templateLimit,
            });

            await Toast.fire({
                icon: "success",
                title: "Plan created successfully!",
            });

            router.push("/super-admin/plans");

        } catch (error: any) {
            console.error("Create plan error:", error);

            const message =
                error?.response?.data?.message ||
                error?.response?.data?.error ||
                error?.message ||
                "Failed to create plan. Please try again.";

            Toast.fire({
                icon: "error",
                title: message,
            });
        }
    };

    return (
        <div className="bl-page create-plans-page">
            <div className="bl-header">
                <div>
                    <h1 className="bl-title">Create plan</h1>
                    <p className="bl-subtitle">
                        Set the price, duration, limits and features of a new plan.
                    </p>
                </div>
            </div>

            <PlanForm
                submitLabel="Create plan"
                onSubmit={handleSubmit}
                onCancel={() => router.push("/super-admin/plans")}
            />
        </div>
    );
}

export default CreatePlans;
