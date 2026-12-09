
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

    private void validateCategoryLimit(Long companyId, Long excludeCategoryId) {

        LocalDateTime now = LocalDateTime.now();

        SubscriptionEntity subscription = subscriptionRepository
                .findByCompany_IdAndStatusAndStartDateLessThanEqualAndEndDateGreaterThanOrderByStartDateDesc(
                        companyId,
                        SubscriptionEntity.Status.ACTIVE,
                        now,
                        now
                )
                .stream()
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "No active subscription found. Please activate a plan."
                ));

        PlanEntity plan = subscription.getPlan();

        if (plan == null || plan.getTagLimit() == null) {
            throw new ResponseStatusException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Tag limit is not configured in the active plan."
            );
        }

        int tagLimit = plan.getTagLimit();

        if (tagLimit == -1) {
            return;
        }

        // Count categories belonging to this company
        long existingCategoryCount;

        if (excludeCategoryId != null) {
            existingCategoryCount =
                    categoryRepository.countByCompany_IdAndIdNot(
                            companyId,
                            excludeCategoryId
                    );
        } else {
            existingCategoryCount =
                    categoryRepository.countByCompany_Id(companyId);
        }

        if (existingCategoryCount >= tagLimit) {

            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Tag limit reached! Your "
                            + plan.getPlanName()
                            + " plan allows only "
                            + tagLimit
                            + " tags. You have already used "
                            + existingCategoryCount
                            + " tags. Please upgrade your plan."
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
