package com.example.whatsapp.dto.paymentdto;


import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class PaymentOrderResponse {

    private Long subscriptionId;
    private String razorpayOrderId;
    private Long amount;
    private String currency;
    private String razorpayKeyId;
    private String planName;
}