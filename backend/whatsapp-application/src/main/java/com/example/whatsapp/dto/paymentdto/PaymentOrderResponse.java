package com.example.whatsapp.dto.paymentdto;


import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class PaymentOrderResponse {

    private Long subscriptionId;
    private String razorpayOrderId;
    // Amount in the smallest currency unit (paise for INR)
    private Long amount;
    private String currency;
    private String razorpayKeyId;
    private String planName;
}