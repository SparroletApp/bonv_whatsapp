package com.example.whatsapp.entity;

public final class Roles {

    public static final String MANAGER = "MANAGER";
    public static final String STAFF = "STAFF";

    private Roles() {
    }

    public static String normalize(String role) {

        String r = role == null ? "" : role.trim().toUpperCase();

        if (!r.equals(MANAGER) && !r.equals(STAFF)) {
            throw new IllegalArgumentException("Role must be MANAGER or STAFF.");
        }

        return r;
    }

    public static boolean isManager(UserEntity user) {
        return MANAGER.equalsIgnoreCase(user.getRole());
    }
}