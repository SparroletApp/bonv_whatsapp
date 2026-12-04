
import api from "./apiservice";

export interface EmbeddedSignupRequest {
    code: string;
    wabaId: string;
    phoneNumberId: string;
}

export interface EmbeddedSignupResponse {
    message: string;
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
            throw new Error(
                "Company ID not found. Please login again."
            );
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
};

export default embeddedSignupService;
