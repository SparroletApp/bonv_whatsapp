package com.example.whatsapp.service;


import com.example.whatsapp.entity.UserEntity;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
public class CompanyAccess {

    public void assertMember(Long companyId) {
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        if (a == null || !a.isAuthenticated()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please login again.");
        }
        boolean admin = a.getAuthorities().stream()
                .anyMatch(g -> g.getAuthority().equals("ROLE_ADMIN"));
        if (admin) return;

        if (a.getPrincipal() instanceof UserEntity u
                && u.getCompany() != null
                && u.getCompany().getId() != null
                && u.getCompany().getId().equals(companyId)) {
            return;
        }
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not belong to this company.");
    }
}