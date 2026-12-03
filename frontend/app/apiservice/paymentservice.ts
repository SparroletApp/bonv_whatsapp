import api from "./apiservice";
import { unwrap } from "./billingservice";


export interface CreateOrderResponse {
    keyId: string; orderId: string; amountPaise: number; currency: string;
}
export interface PaymentOrder {
    id: number; razorpayOrderId: string; razorpayPaymentId: string | null;
    amount: number; gstAmount: number; totalAmount: number;
    currency: string; status: string; failureReason?: string | null;
    createdAt: string; paidAt?: string | null;
}

const paymentService = {
    createOrder: (companyId: number, amount: number) =>
        api.post("/payments/create-order", { companyId, amount })
            .then((r) => unwrap<CreateOrderResponse>(r)),
    verify: (data: {
        companyId: number; razorpayOrderId: string;
        razorpayPaymentId: string; razorpaySignature: string;
    }) => api.post("/payments/verify", data).then((r) => unwrap<PaymentOrder>(r)),
    history: (companyId: number) =>
        api.get("/payments/history", { params: { companyId } })
            .then((r) => unwrap<PaymentOrder[]>(r)),
    adminCredit: (companyId: number, amount: number, note: string) =>
        api.post("/billing/admin/credit", { companyId, amount, note }),
    adminDebit: (companyId: number, amount: number, note: string) =>
        api.post("/billing/admin/debit", { companyId, amount, note }),
};

export default paymentService;