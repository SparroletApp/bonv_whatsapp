package com.example.whatsapp.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

@Getter
@Setter
@Entity
@Table(name = "call_logs",
        indexes = @Index(name = "idx_call_company_time", columnList = "companyId,startedAt"))
public class CallLogEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 200)
    private String callId;

    @Column(nullable = false)
    private Long companyId;
    private String phone;
    private String name;
    private String direction;
    private String status;
    private Long staffId;
    private String staffName;
    private LocalDateTime startedAt;
    private LocalDateTime answeredAt;
    private LocalDateTime endedAt;
}