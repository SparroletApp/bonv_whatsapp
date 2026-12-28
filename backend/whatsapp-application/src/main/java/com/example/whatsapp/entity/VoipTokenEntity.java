package com.example.whatsapp.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "voip_tokens")
@Getter
@NoArgsConstructor
@AllArgsConstructor
public class VoipTokenEntity {
    @Id
    private String token;
    private Long userId;
}