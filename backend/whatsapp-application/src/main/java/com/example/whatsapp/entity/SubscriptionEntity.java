package com.example.whatsapp.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "subscriptions")
@Getter
@Setter
public class SubscriptionEntity extends BaseEntity {

    public enum Status { PENDING, ACTIVE, UPCOMING, EXPIRED, CANCELLED }

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "company_id", nullable = false)
    private Company company;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "plan_id", nullable = false)
    private PlanEntity plan;

    @Column(name = "price_paid", nullable = false, precision = 10, scale = 2)
    private BigDecimal pricePaid;

    @Column(name = "currency", length = 3)
    private String currency;

    @Column(name = "start_date", nullable = false)
    private LocalDateTime startDate;

    @Column(name = "end_date", nullable = false)
    private LocalDateTime endDate;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private Status status = Status.PENDING;

    @Column(name = "payment_id", length = 100)
    private String paymentId;

    @Column(name = "razorpay_order_id", length = 100, unique = true)
    private String razorpayOrderId;


    public static SubscriptionEntity pending(Company company, PlanEntity plan,
                                             String currency, String razorpayOrderId) {
        SubscriptionEntity s = new SubscriptionEntity();
        s.setCompany(company);
        s.setPlan(plan);
        s.setPricePaid(plan.getPrice());
        s.setCurrency(currency);
        s.setRazorpayOrderId(razorpayOrderId);
        s.setStartDate(LocalDateTime.now());
        s.setEndDate(s.getStartDate().plusDays(plan.getDurationInDays()));
        s.setStatus(Status.PENDING);
        return s;
    }



    public boolean isExpired() {
        return LocalDateTime.now().isAfter(endDate);
    }
    // Normal activation after Razorpay payment
    public void activate(String paymentId, LocalDateTime start) {
        this.paymentId = paymentId;
        this.startDate = start;
        this.endDate = start.plusDays(plan.getDurationInDays());
        this.status = Status.ACTIVE;
    }

    public void activateByAdmin(LocalDateTime start) {
        this.paymentId = null;
        this.razorpayOrderId = null;

        this.startDate = start;
        this.endDate = start.plusDays(plan.getDurationInDays());

        this.status = Status.ACTIVE;
    }

    private void applyDates(LocalDateTime start) {
        this.startDate = start;
        this.endDate = start.plusDays(plan.getDurationInDays());
    }

    public void activateNow(String paymentId, LocalDateTime start) {
        this.paymentId = paymentId;
        applyDates(start);
        this.status = Status.ACTIVE;
    }

    public void schedule(String paymentId, LocalDateTime start) {
        this.paymentId = paymentId;
        applyDates(start);
        this.status = Status.UPCOMING;
    }

    public void promote() {
        this.status = Status.ACTIVE;
    }
}