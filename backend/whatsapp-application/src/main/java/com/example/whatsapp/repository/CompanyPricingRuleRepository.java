package com.example.whatsapp.repository;

import com.example.whatsapp.entity.BillingEnums;
import com.example.whatsapp.entity.CompanyPricingRule;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface CompanyPricingRuleRepository extends JpaRepository<CompanyPricingRule, Long> {

    @Query("""
           select r from CompanyPricingRule r
           where r.active = true
             and (r.companyId = :companyId or r.companyId is null)
             and (r.category = :category or r.category is null)
           """)
    List<CompanyPricingRule> findCandidates(@Param("companyId") Long companyId,
                                            @Param("category") BillingEnums.MessageCategory category);

    List<CompanyPricingRule> findByCompanyId(Long companyId);
}
