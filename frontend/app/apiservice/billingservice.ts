import api from "./apiservice";

// Works whether your axios instance returns the AxiosResponse or already unwraps .data
export const unwrap = <T,>(r: any): T =>
    (r && typeof r === "object" && "data" in r && "status" in r ? r.data : r) as T;

export interface WalletInfo {
    balance: number; currency: string; creditLimit: number; lowBalanceThreshold: number;
    billingMode?: "WALLET" | "META_DIRECT";
}
export interface WalletTxn {
    id: number; type: string; amount: number; balanceAfter: number;
    reference: string; description: string; createdAt: string;
}
export interface UsageRow { market: string; category: string; messages: number; amount: number; }
export interface UsageInfo { totalMessages: number; totalSpend: number; rows: UsageRow[]; }
export interface CompanyUsage {
    companyId: number; companyName: string; balance: number; currency: string;
    messages: number; spend: number; rows: UsageRow[];
}

const billingService = {
    wallet: (companyId: number) =>
        api.get("/billing/wallet", { params: { companyId } }).then((r) => unwrap<WalletInfo>(r)),
    transactions: (companyId: number, page = 0, size = 20) =>
        api.get("/billing/transactions", { params: { companyId, page, size } })
            .then((r) => unwrap<WalletTxn[]>(r)),
    usage: (companyId: number, days: number) =>
        api.get("/billing/usage", { params: { companyId, days } }).then((r) => unwrap<UsageInfo>(r)),
    adminUsage: (days: number) =>
        api.get("/billing/admin/usage", { params: { days } }).then((r) => unwrap<CompanyUsage[]>(r)),
};

export default billingService;