
package com.example.whatsapp.service.impl;

import com.example.whatsapp.dto.categorydto.*;
import com.example.whatsapp.entity.CategoryEntity;
import com.example.whatsapp.entity.Company;
import com.example.whatsapp.entity.PlanEntity;
import com.example.whatsapp.entity.SubscriptionEntity;

import com.example.whatsapp.repository.CategoryRepository;
import com.example.whatsapp.repository.CompanyRepository;
import com.example.whatsapp.repository.SubscriptionRepository;

import com.example.whatsapp.service.CategoryService;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional
public class CategoryServiceImpl implements CategoryService {

    private final CategoryRepository categoryRepository;
    private final CompanyRepository companyRepository;
    private final SubscriptionRepository subscriptionRepository;

    @Override
    public CategoryResponseDto createCategory(CategoryCreateDto dto) {

        if (dto.getCompanyId() == null || dto.getCompanyId() <= 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Valid Company ID is required"
            );
        }

        if (dto.getCategoryName() == null ||
                dto.getCategoryName().trim().isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Category name is required"
            );
        }

        String categoryName = dto.getCategoryName().trim();

        Company company = companyRepository.findById(dto.getCompanyId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Company not found"
                ));

        // Check active company's tag/category limit
        validateCategoryLimit(dto.getCompanyId(), null);

        CategoryEntity category = new CategoryEntity();

        category.setCategoryName(categoryName);
        category.setCompany(company);

        CategoryEntity savedCategory = categoryRepository.save(category);

        return mapToResponse(savedCategory);
    }

    @Override
    @Transactional(readOnly = true)
    public List<CategoryResponseDto> getAllCategories() {

        return categoryRepository.findAll()
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public CategoryResponseDto getCategoryById(CategoryIdDto dto) {

        CategoryEntity category = categoryRepository.findById(dto.getId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Category not found"
                ));

        return mapToResponse(category);
    }

    @Override
    public CategoryResponseDto updateCategory(CategoryUpdateDto dto) {

        CategoryEntity category = categoryRepository.findById(dto.getId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Category not found"
                ));

        if (dto.getCompanyId() == null || dto.getCompanyId() <= 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Valid Company ID is required"
            );
        }

        if (dto.getCategoryName() == null ||
                dto.getCategoryName().trim().isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Category name is required"
            );
        }

        String categoryName = dto.getCategoryName().trim();

        Company company = companyRepository.findById(dto.getCompanyId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Company not found"
                ));

        // Check the target company's limit.
        // Exclude the current category from the count.
        validateCategoryLimit(dto.getCompanyId(), category.getId());

        category.setCategoryName(categoryName);
        category.setCompany(company);

        CategoryEntity updatedCategory = categoryRepository.save(category);

        return mapToResponse(updatedCategory);
    }

    @Override
    public void deleteCategory(CategoryIdDto dto) {

        CategoryEntity category = categoryRepository.findById(dto.getId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Category not found"
                ));

        categoryRepository.delete(category);
    }

    @Override
    @Transactional(readOnly = true)
    public List<CategoryResponseDto> getCategoriesByCompanyId(
            CategoryCompanyIdDto dto) {

        if (dto.getCompanyId() == null || dto.getCompanyId() <= 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Valid Company ID is required"
            );
        }

        if (!companyRepository.existsById(dto.getCompanyId())) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Company not found"
            );
        }

        return categoryRepository.findByCompany_Id(dto.getCompanyId())
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    /**
     * Validate category count against the company's active subscription plan.
     *
     * tagLimit = -1 means unlimited.
     */
    private void validateCategoryLimit(
            Long companyId,
            Long excludeCategoryId) {

        LocalDateTime now = LocalDateTime.now();

        // Find the currently active subscription for this company.
        List<SubscriptionEntity> subscriptions =
                subscriptionRepository
                        .findByCompany_IdAndStatusAndStartDateLessThanEqualAndEndDateGreaterThanOrderByStartDateDesc(
                                companyId,
                                SubscriptionEntity.Status.ACTIVE,
                                now,
                                now
                        );

        SubscriptionEntity activeSubscription = subscriptions.stream()
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "No active subscription found for this company. Please activate a plan."
                ));

        PlanEntity plan = activeSubscription.getPlan();

        if (plan == null || plan.getTagLimit() == null) {
            throw new ResponseStatusException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Category limit is not configured for this plan"
            );
        }

        int tagLimit = plan.getTagLimit();

        if (tagLimit < 0) {
            return;
        }

        long categoryCount;

        if (excludeCategoryId != null) {

            categoryCount = categoryRepository
                    .countByCompany_IdAndIdNot(
                            companyId,
                            excludeCategoryId
                    );

        } else {

            categoryCount = categoryRepository
                    .countByCompany_Id(companyId);
        }

        // Check plan limit
        if (categoryCount >= tagLimit) {

            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Category limit reached! Your "
                            + plan.getPlanName()
                            + " plan allows only "
                            + tagLimit
                            + " categories. You have already used "
                            + categoryCount
                            + " categories. Please upgrade your plan."
            );
        }
    }

    private CategoryResponseDto mapToResponse(CategoryEntity category) {

        CategoryResponseDto response = new CategoryResponseDto();

        response.setId(category.getId());
        response.setCategoryName(category.getCategoryName());
        response.setCompanyId(category.getCompany().getId());
        response.setCreatedAt(category.getCreatedAt());
        response.setUpdatedAt(category.getUpdatedAt());

        return response;
    }
}
