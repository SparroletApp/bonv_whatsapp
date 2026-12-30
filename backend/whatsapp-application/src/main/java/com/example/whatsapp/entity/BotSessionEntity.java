package com.example.whatsapp.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;


@Entity
@Table(
        name = "bot_sessions",
        uniqueConstraints = @UniqueConstraint(columnNames = {"company_id", "phone"})
)
@Getter
@Setter
public class BotSessionEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "company_id", nullable = false)
    private Long companyId;

    @Column(nullable = false, length = 30)
    private String phone;

    private Long flowId;

    @Column(length = 100)
    private String currentNodeId;

    @Column(nullable = false, length = 20)
    private String waitingFor = "NONE";

    @Column(nullable = false, columnDefinition = "TEXT")
    private String variablesJson = "{}";

    private LocalDateTime updatedAt;

    @Column(name = "resume_at")
    private LocalDateTime resumeAt;

    @PrePersist
    @PreUpdate
    public void touch() {
        updatedAt = LocalDateTime.now();
    }
}
