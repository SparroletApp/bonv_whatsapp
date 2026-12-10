package com.example.whatsapp.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;

@Entity
@Table(
        name = "bot_reply_usage",
        uniqueConstraints = @UniqueConstraint(columnNames = {"company_id", "period_start"})
)
@Getter
@Setter
public class BotReplyUsageEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "company_id", nullable = false)
    private Long companyId;

    @Column(name = "period_start", nullable = false)
    private LocalDateTime periodStart;

    @Column(name = "used", nullable = false)
    private int used = 0;
}