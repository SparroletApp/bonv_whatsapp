import api from "./apiservice";
import type { SubscriptionResponseDto } from "./subscriptionservice";

export interface SubscriptionOrderRequestDto {
    companyId: number;
    planId: number;
}

export interface PaymentOrderDto {
    subscriptionId: number;
    razorpayOrderId: string;
    amount: number;
    currency: string;
    razorpayKeyId: string;
    planName: string;
}

export interface PaymentVerifyRequestDto {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
}

export interface CheckoutHandlers {
    onSuccess: (payload: PaymentVerifyRequestDto) => void;
    onDismiss?: () => void;
    onFailed?: (message: string) => void;
}

declare global {
    interface Window {
        Razorpay?: any;
    }
}

export function loadRazorpayScript(): Promise<boolean> {
    return new Promise((resolve) => {
        if (window.Razorpay) {
            resolve(true);
            return;
        }
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.onload = () => resolve(true);
        script.onerror = () => resolve(false);
        document.body.appendChild(script);
    });
}

const paymentService = {
    createOrder: (data: SubscriptionOrderRequestDto) =>
        api.post<PaymentOrderDto>("/api/payments/subscriptions/order", data),

    verify: (data: PaymentVerifyRequestDto) =>
        api.post<SubscriptionResponseDto>("/api/payments/subscriptions/verify", data),

    openCheckout: (order: PaymentOrderDto, handlers: CheckoutHandlers) => {
        const rzp = new window.Razorpay({
            key: order.razorpayKeyId,
            amount: order.amount,
            currency: order.currency,
            name: "Bonv",
            description: order.planName,
            order_id: order.razorpayOrderId,
            handler: (res: {
                razorpay_order_id: string;
                razorpay_payment_id: string;
                razorpay_signature: string;
            }) =>
                handlers.onSuccess({
                    razorpayOrderId: res.razorpay_order_id,
                    razorpayPaymentId: res.razorpay_payment_id,
                    razorpaySignature: res.razorpay_signature,
                }),
            modal: { ondismiss: () => handlers.onDismiss?.() },
            theme: { color: "#2563eb" },
        });

        rzp.on("payment.failed", (res: { error?: { description?: string } }) =>
            handlers.onFailed?.(res.error?.description ?? "Payment failed")
        );

        rzp.open();
    },
};

export default paymentService;