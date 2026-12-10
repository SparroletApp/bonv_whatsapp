package com.example.whatsapp.service;

import com.example.whatsapp.dto.campaign.*;
import com.example.whatsapp.entity.*;
import com.example.whatsapp.repository.*;
import com.example.whatsapp.util.AppTime;
import com.example.whatsapp.util.PhoneUtil;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class CampaignService {

    private final CampaignRepository campaignRepo;
    private final TemplateRepository templateRepo;
    private final ContactRepository contactRepo;
    private final WhatsappRepository messageRepo;
    private final ObjectMapper mapper;
    private final CompanyRepository companyRepo;
    private final SubscriptionRepository subscriptionRepo;
    @Transactional
    public CampaignResponse create(CampaignCreateRequest req) {
        if (req == null) {
            throw new IllegalArgumentException("Campaign request is required");
        }
        if (req.name() == null || req.name().isBlank()) {
            throw new IllegalArgumentException("Campaign name is required");
        }
        if (req.templateId() == null) {
            throw new IllegalArgumentException("Please select a template");
        }
        if (req.categoryIds() == null || req.categoryIds().isEmpty()) {
            throw new IllegalArgumentException("Select at least one category");
        }
        if (req.companyId() == null) {
            throw new IllegalArgumentException("Company ID is required");
        }

        Company company = companyRepo.findById(req.companyId())
                .orElseThrow(() ->
                        new IllegalArgumentException("Company not found"));

        validateCampaignLimit(company.getId());

        validateCompanyWhatsapp(company);

        LocalDateTime scheduledAt = req.scheduledAt();
        if (scheduledAt != null
                && scheduledAt.isBefore(AppTime.now().plusMinutes(1))) {
            throw new IllegalArgumentException(
                    "Schedule time must be at least 1 minute in the future"
            );
        }
        TemplateEntity tpl = templateRepo.findById(req.templateId())
                .orElseThrow(() ->
                        new IllegalArgumentException("Template not found"));
        if (!"APPROVED".equalsIgnoreCase(tpl.getStatus())) {
            throw new IllegalArgumentException(
                    "Template is not approved yet. Current status: "
                            + tpl.getStatus()
            );
        }
        String headerMediaUrl = tpl.getHeaderMediaUrl();
        if (headerMediaUrl != null) {
            headerMediaUrl = headerMediaUrl.trim();
            if (headerMediaUrl.isBlank()) {
                headerMediaUrl = null;
            }
        }
        validateTemplateHeader(tpl, headerMediaUrl);
        int varCount = tpl.getVariableCount();
        List<String> mapping;
        if (varCount == 1) {
            mapping = new ArrayList<>(List.of("NAME"));
        } else {
            mapping = req.variableMapping() == null
                    ? new ArrayList<>()
                    : new ArrayList<>(req.variableMapping());
            if (mapping.size() < varCount) {
                throw new IllegalArgumentException(
                        "Map all " + varCount + " template variables"
                );
            }
        }
        Set<String> seen = new HashSet<>();
        List<ContactEntity> contacts = new ArrayList<>();
        List<String> phones = new ArrayList<>();
        for (ContactEntity ct :
                contactRepo.findByCategoryIdIn(req.categoryIds())) {
            String phone = PhoneUtil.normalize(ct.getPhone());
            if (phone == null || phone.isBlank()) {
                continue;
            }
            if (!seen.add(phone)) {
                continue;
            }
            contacts.add(ct);
            phones.add(phone);
        }
        if (contacts.isEmpty()) {
            throw new IllegalArgumentException(
                    "Selected categories have no contacts with valid phone numbers"
            );
        }
        CampaignEntity campaign = new CampaignEntity();
        campaign.setName(req.name().trim());
        campaign.setTemplateId(tpl.getId());
        campaign.setTemplateName(tpl.getName());
        campaign.setCompany(company);
        campaign.setCategoryIds(
                req.categoryIds()
                        .stream()
                        .map(String::valueOf)
                        .collect(Collectors.joining(","))
        );
        campaign.setVariableMapping(toJson(mapping));
        campaign.setTotalCount(contacts.size());
        campaign.setScheduledAt(scheduledAt);
        if (scheduledAt == null) {
            campaign.setStatus("RUNNING");
            campaign.setStartedAt(AppTime.now());
        } else {
            campaign.setStatus("SCHEDULED");
        }
        campaign = campaignRepo.save(campaign);
        List<WhatsappEntity> messages = new ArrayList<>();
        for (int idx = 0; idx < contacts.size(); idx++) {
            ContactEntity contact = contacts.get(idx);
            List<String> params = new ArrayList<>();
            for (int i = 0; i < varCount; i++) {
                params.add(resolve(mapping.get(i), contact));
            }
            WhatsappEntity message = new WhatsappEntity();
            message.setCompany(company);
            message.setRecipientName(contact.getName());
            message.setRecipientPhone(phones.get(idx));
            message.setTemplateName(tpl.getName());
            message.setLanguageCode(tpl.getLanguage());
            message.setMessageType("TEMPLATE");
            message.setMessage(
                    render(tpl.getBody(), params)
            );
            message.setTemplateParams(toJson(params));
            message.setHeaderType(tpl.getHeaderType());
            message.setHeaderMediaUrl(headerMediaUrl);
            message.setCampaignId(campaign.getId());
            message.setDirection("OUTBOUND");
            message.setStatus(scheduledAt == null ? "PENDING" : "SCHEDULED");
            messages.add(message);
        }

        messageRepo.saveAll(messages);

        return toResponse(campaign);
    }

    @Transactional
    public CampaignResponse cancel(Long id) {

        CampaignEntity campaign = campaignRepo.findById(id)
                .orElseThrow(() ->
                        new IllegalArgumentException("Campaign not found"));

        if (!"SCHEDULED".equals(campaign.getStatus())) {
            throw new IllegalArgumentException(
                    "Only scheduled campaigns can be cancelled"
            );
        }

        campaign.setStatus("CANCELLED");
        campaign.setCompletedAt(AppTime.now());
        campaign = campaignRepo.save(campaign);

        messageRepo.markCancelled(id);

        return toResponse(campaign);
    }

    private void validateCompanyWhatsapp(Company company) {

        if (company.getWhatsappAccessToken() == null
                || company.getWhatsappAccessToken().isBlank()) {
            throw new IllegalStateException(
                    "WhatsApp access token is missing for this company."
            );
        }
        if (company.getWhatsappPhoneNumberId() == null
                || company.getWhatsappPhoneNumberId().isBlank()) {
            throw new IllegalStateException(
                    "WhatsApp Phone Number ID is missing for this company."
            );
        }
        if (company.getWhatsappApiVersion() == null
                || company.getWhatsappApiVersion().isBlank()) {
            throw new IllegalStateException(
                    "WhatsApp API version is missing for this company."
            );
        }
    }

    private void validateTemplateHeader(
            TemplateEntity tpl,
            String mediaUrl
    ) {

        String headerType = tpl.getHeaderType();

        if (headerType == null
                || headerType.isBlank()
                || "NONE".equalsIgnoreCase(headerType)
                || "TEXT".equalsIgnoreCase(headerType)) {
            return;
        }

        if ("LOCATION".equalsIgnoreCase(headerType)) {
            throw new IllegalArgumentException(
                    "Location header templates are not supported in campaigns yet"
            );
        }

        if (!List.of("IMAGE", "VIDEO", "DOCUMENT")
                .contains(headerType.toUpperCase(Locale.ROOT))) {

            throw new IllegalArgumentException(
                    "Unsupported template header type: " + headerType
            );
        }

        if (mediaUrl == null || mediaUrl.isBlank()) {
            throw new IllegalArgumentException(
                    "This " + headerType + " template does not have saved media. "
                            + "Please upload the media when creating the template."
            );
        }

        URI uri;

        try {
            uri = URI.create(mediaUrl);
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException(
                    "Invalid template media URL. "
                            + "Please check the media saved with this template."
            );
        }

        if (!"https".equalsIgnoreCase(uri.getScheme())
                || uri.getHost() == null
                || uri.getHost().isBlank()) {

            throw new IllegalArgumentException(
                    "Template media URL must be a valid public HTTPS URL"
            );
        }
    }

    @Transactional(readOnly = true)
    public List<CampaignResponse> list() {

        return campaignRepo.findAllByOrderByCreatedAtDesc()
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public CampaignResponse get(Long id) {

        CampaignEntity campaign = campaignRepo.findById(id)
                .orElseThrow(() ->
                        new IllegalArgumentException("Campaign not found"));

        return toResponse(campaign);
    }

    @Transactional(readOnly = true)
    public List<CampaignMessageDto> messages(Long id) {

        if (!campaignRepo.existsById(id)) {
            throw new IllegalArgumentException("Campaign not found");
        }

        return messageRepo.findByCampaignIdOrderByIdAsc(id)
                .stream()
                .map(m -> new CampaignMessageDto(
                        m.getId(),
                        m.getRecipientName(),
                        m.getRecipientPhone(),
                        m.getStatus(),
                        m.getErrorMessage(),
                        m.getSentAt(),
                        m.getDeliveredAt(),
                        m.getReadAt()
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<CampaignResponse> getByCompanyId(Long companyId) {

        if (companyId == null) {
            throw new IllegalArgumentException("Company ID is required");
        }

        if (!companyRepo.existsById(companyId)) {
            throw new IllegalArgumentException("Company not found");
        }

        return campaignRepo
                .findAllByCompany_IdOrderByCreatedAtDesc(companyId)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    private CampaignResponse toResponse(CampaignEntity campaign) {

        Map<String, Long> counts = new HashMap<>();

        for (Object[] row : messageRepo.statusCounts(campaign.getId())) {
            counts.put(
                    String.valueOf(row[0]),
                    ((Number) row[1]).longValue()
            );
        }

        long pending =
                counts.getOrDefault("PENDING", 0L)
                        + counts.getOrDefault("PROCESSING", 0L)
                        + counts.getOrDefault("SCHEDULED", 0L);

        long read = counts.getOrDefault("READ", 0L);

        long delivered =
                read + counts.getOrDefault("DELIVERED", 0L);

        long sent =
                delivered + counts.getOrDefault("SENT", 0L);

        long failed = counts.getOrDefault("FAILED", 0L);
        LocalDateTime repliesSince = campaign.getStartedAt() != null
                ? campaign.getStartedAt()
                : campaign.getCreatedAt();

        long replied = repliesSince == null
                ? 0L
                : messageRepo.countReplies(
                campaign.getId(),
                repliesSince
        );

        return new CampaignResponse(
                campaign.getId(),
                campaign.getName(),
                campaign.getTemplateName(),
                campaign.getStatus(),
                campaign.getTotalCount(),
                pending,
                sent,
                delivered,
                read,
                failed,
                replied,
                campaign.getCreatedAt(),
                campaign.getCompletedAt(),
                campaign.getScheduledAt(),
                campaign.getCompany().getId()
        );
    }

    private String resolve(String source, ContactEntity contact) {

        if (source == null || source.isBlank()) {
            return "-";
        }

        if (source.startsWith("TEXT:")) {
            String value = source.substring(5);
            return value.isBlank() ? "-" : value;
        }

        String value = switch (source) {
            case "NAME" -> contact.getName();
            case "PHONE" -> contact.getPhone();
            case "EMAIL" -> contact.getEmail();
            default -> source;
        };

        return value == null || value.isBlank() ? "-" : value;
    }

    private String render(String body, List<String> params) {

        String result = body == null ? "" : body;

        for (int i = 0; i < params.size(); i++) {
            result = result.replace(
                    "{{" + (i + 1) + "}}",
                    params.get(i)
            );
        }

        return result;
    }

    private void validateCampaignLimit(Long companyId) {
        LocalDateTime now = AppTime.now();
        SubscriptionEntity subscription = subscriptionRepo
                .findByCompany_IdAndStatusAndStartDateLessThanEqualAndEndDateGreaterThanOrderByStartDateDesc(
                        companyId,
                        SubscriptionEntity.Status.ACTIVE,
                        now,
                        now
                )
                .stream()
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException(
                        "No active subscription found. Please activate a plan."
                ));
        PlanEntity plan = subscription.getPlan();
        if (plan == null || plan.getCampaignLimit() == null) {
            throw new IllegalStateException(
                    "Campaign limit is not configured in the active plan."
            );
        }
        int campaignLimit = plan.getCampaignLimit();
        if (campaignLimit == -1) {
            return;
        }
        long usedInPeriod = campaignRepo
                .countByCompany_IdAndCreatedAtBetween(
                        companyId,
                        subscription.getStartDate(),
                        subscription.getEndDate()
                );
        if (usedInPeriod >= campaignLimit) {
            throw new IllegalArgumentException(
                    "Campaign limit reached! Your "
                            + plan.getPlanName()
                            + " plan allows "
                            + campaignLimit
                            + " campaigns between "
                            + subscription.getStartDate().toLocalDate()
                            + " and "
                            + subscription.getEndDate().toLocalDate()
                            + ". You have used "
                            + usedInPeriod
                            + ". Please upgrade your plan or wait for your next plan period."
            );
        }
    }

    private String toJson(Object value) {

        try {
            return mapper.writeValueAsString(value);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException(
                    "Unable to convert campaign data to JSON",
                    ex
            );
        }
    }
}