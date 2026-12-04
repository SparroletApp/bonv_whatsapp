import api from "./apiservice";

export type BillingCurrency = "INR" | "USD" | "AUD" | "EUR" | "GBP" | "IDR";

export interface EmbeddedSignupRequest {
    code: string;
    wabaId: string;
    phoneNumberId: string;
    billingCurrency: BillingCurrency;
}

export interface EmbeddedSignupResponse {
    message: string;
    billingMode?: "WALLET" | "META_DIRECT";
}
const embeddedSignupService = {
    connect: async (
        payload: EmbeddedSignupRequest
    ): Promise<EmbeddedSignupResponse> => {
        const companyId =
            typeof window !== "undefined"
                ? sessionStorage.getItem("companyId")
                : null;

        if (!companyId) {
            throw new Error("Company ID not found. Please login again.");
        }

        return api.post<EmbeddedSignupResponse>(
            "/whatsapp/embedded-signup/connect",
            payload,
            {
                headers: {
                    "X-Company-Id": companyId,
                },
            }
        );
    },

    disconnect: async (companyId: number): Promise<{ message: string }> => {
    return api.delete<{ message: string }>(
        "/whatsapp/embedded-signup/disconnect",
        {
            headers: {
                "X-Company-Id": String(companyId),
            },
        }
    );
},
};

export default embeddedSignupService;