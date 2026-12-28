package com.example.whatsapp.repository;

import com.example.whatsapp.entity.VoipTokenEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface VoipTokenRepository extends JpaRepository<VoipTokenEntity, String> {
}