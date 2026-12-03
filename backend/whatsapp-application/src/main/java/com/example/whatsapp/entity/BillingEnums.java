package com.example.whatsapp.entity;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public final class BillingEnums {
    private BillingEnums() {}
    public enum MessageCategory {
        MARKETING, UTILITY, AUTHENTICATION, AUTHENTICATION_INTERNATIONAL, SERVICE, REFERRAL_CONVERSION;
        public static MessageCategory fromMeta(String value) {
            if (value == null || value.isBlank()) return null;
            return valueOf(value.trim().toUpperCase().replace('-', '_'));
        }
        public boolean isFreeByDefault() {
            return this == SERVICE || this == REFERRAL_CONVERSION;
        }
    }
    public enum NumberMode { SHARED, OWN }
    public enum MarkupType { PERCENT, FLAT }
    public enum TxnType { CREDIT_RECHARGE, DEBIT_MESSAGE, REFUND, ADJUSTMENT,TOPUP, ADMIN_CREDIT, ADMIN_DEBIT }
    public enum MessageStatus {
        SENT(1), DELIVERED(2), READ(3), FAILED(9);
        public final int rank;
        MessageStatus(int rank) { this.rank = rank; }
    }
    public enum PaymentStatus { CREATED, PAID, FAILED, REFUNDED }
    public enum InvoiceStatus { DRAFT, ISSUED, PAID, VOID }
    public enum ReconStatus { MATCHED, MISMATCH, ERROR }
}
