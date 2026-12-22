
package com.example.whatsapp.service.impl;

import com.example.whatsapp.service.JwtService;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;

@Service
public class JwtServiceImpl implements JwtService {

    private final SecretKey secretKey;

    public JwtServiceImpl(
            @Value("${jwt.secret}") String secret
    ) {
        this.secretKey = Keys.hmacShaKeyFor(
                Decoders.BASE64.decode(secret)
        );
    }

    // ==========================================
    // GENERATE JWT TOKEN - NO EXPIRATION
    // ==========================================

    @Override
    public String generateToken(String email) {

        return Jwts.builder()
                .subject(email)
                .issuedAt(new java.util.Date())
                // No expiration claim
                .signWith(secretKey)
                .compact();
    }

    // ==========================================
    // EXTRACT EMAIL
    // ==========================================

    @Override
    public String extractEmail(String token) {

        return extractAllClaims(token).getSubject();
    }

    // ==========================================
    // VALIDATE JWT TOKEN
    // ==========================================

    @Override
    public boolean isTokenValid(String token) {

        try {

            Claims claims = extractAllClaims(token);

            // Validate subject
            if (claims.getSubject() == null ||
                    claims.getSubject().isBlank()) {
                return false;
            }

            // No expiration validation.
            // Signature is still verified by the parser.

            return true;

        } catch (Exception e) {

            return false;
        }
    }

    // ==========================================
    // EXTRACT ALL CLAIMS
    // ==========================================

    private Claims extractAllClaims(String token) {

        return Jwts.parser()
                .verifyWith(secretKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }
}
