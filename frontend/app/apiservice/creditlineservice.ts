import api from "./apiservice";

export interface CreditLineResponse {
    message: string;
}

const creditLineService = {
    share: async (): Promise<CreditLineResponse> => {
        const companyId =
            typeof window !== "undefined"
                ? sessionStorage.getItem("companyId")
                : null;

        if (!companyId) {
            throw new Error("Company ID not found. Please login again.");
        }

        return api.post<CreditLineResponse>(
            "/whatsapp/credit-line/share",
            {},
            { headers: { "X-Company-Id": companyId } }
        );
    },
};

export default creditLineService;