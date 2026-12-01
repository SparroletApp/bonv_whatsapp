package com.example.whatsapp.service;

import com.example.whatsapp.client.WhatsappClient;
import com.example.whatsapp.dto.inbox.*;
import com.example.whatsapp.entity.Company;
import com.example.whatsapp.entity.WhatsappEntity;
import com.example.whatsapp.entity.TemplateEntity;
import com.example.whatsapp.repository.CompanyRepository;
import com.example.whatsapp.repository.WhatsappRepository;
import com.example.whatsapp.repository.TemplateRepository;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

@Slf4j
@Service
@RequiredArgsConstructor
public class InboxService {

    private static final long WINDOW_HOURS = 24;

    private static final long MAX_IMAGE = 5L * 1024 * 1024;
    private static final long MAX_AUDIO = 16L * 1024 * 1024;
    private static final long MAX_VIDEO = 16L * 1024 * 1024;
    private static final long MAX_DOCUMENT = 100L * 1024 * 1024;

    private final TemplateRepository templateRepo;
    private final ObjectMapper mapper;
    private final CompanyRepository companyRepo;
    private final WhatsappRepository repo;
    private final WhatsappClient client;

    /**
     * Must use the same zone that WhatsappEntity.createdAt uses
     * (LocalDateTime.now() = JVM default zone, which is UTC in the container).
     * Mixing zones makes the 24-hour window calculation wrong.
     */
    private final Clock clock = Clock.systemDefaultZone();

    private LocalDateTime currentTime() {
        return LocalDateTime.now(clock);
    }

    // =========================================================
    // CONVERSATIONS
    // =========================================================

    @Transactional(readOnly = true)
    public List<ConversationDto> conversations(Long companyId) {

        getWhatsappCompany(companyId);

        Map<String, Long> unread = new HashMap<>();

        for (Object[] r : repo.unreadCounts()) {
            unread.put((String) r[0], ((Number) r[1]).longValue());
        }

        Map<String, LocalDateTime> lastInbound = new HashMap<>();

        for (Object[] r : repo.lastInboundTimes()) {
            lastInbound.put((String) r[0], (LocalDateTime) r[1]);
        }

        return repo.findLatestPerPhone()
                .stream()
                .map(m -> {

                    LocalDateTime inboundTime =
                            lastInbound.get(m.getRecipientPhone());

                    LocalDateTime expiresAt = inboundTime == null
                            ? null
                            : inboundTime.plusHours(WINDOW_HOURS);

                    return new ConversationDto(
                            m.getRecipientPhone(),
                            m.getRecipientName(),
                            preview(m),
                            m.getCreatedAt(),
                            m.getDirection(),
                            unread.getOrDefault(m.getRecipientPhone(), 0L),
                            inboundTime,
                            expiresAt
                    );
                })
                .sorted(
                        Comparator.comparing(
                                ConversationDto::lastMessageAt,
                                Comparator.nullsLast(Comparator.naturalOrder())
                        ).reversed()
                )
                .toList();
    }

    // =========================================================
    // MESSAGES
    // =========================================================

    @Transactional(readOnly = true)
    public List<InboxMessageDto> messages(Long companyId, String phone) {

        getWhatsappCompany(companyId);

        return repo.findByCompany_IdAndRecipientPhoneOrderByCreatedAtAsc(
                        companyId,
                        phone
                )
                .stream()
                .map(this::toDto)
                .toList();
    }

    // =========================================================
    // MARK CONVERSATION AS READ
    // =========================================================

    @Transactional
    public void markRead(Long companyId, String phone) {

        getWhatsappCompany(companyId);

        repo.markConversationRead(phone);
    }

    // =========================================================
    // CHECK 24-HOUR WHATSAPP WINDOW
    // =========================================================

    private WhatsappEntity requireOpenWindow(Long companyId, String phone) {

        WhatsappEntity lastIn = repo
                .findFirstByCompany_IdAndRecipientPhoneAndDirectionOrderByCreatedAtDesc(
                        companyId,
                        phone,
                        "INBOUND"
                )
                .orElseThrow(() -> new IllegalStateException(
                        "This contact has not messaged you yet. Send a template first."
                ));

        LocalDateTime expiry =
                lastIn.getCreatedAt().plusHours(WINDOW_HOURS);

        if (!currentTime().isBefore(expiry)) {

            throw new IllegalStateException(
                    "The 24-hour reply window is closed. Send an approved template instead."
            );
        }

        return lastIn;
    }

    // =========================================================
    // GET WHATSAPP COMPANY
    // =========================================================

    private Company getWhatsappCompany(Long companyId) {

        if (companyId == null) {
            throw new IllegalArgumentException("Company ID is required.");
        }

        Company company = companyRepo.findById(companyId)
                .orElseThrow(() -> new IllegalArgumentException(
                        "Company not found."
                ));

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

        return company;
    }

    // =========================================================
    // REPLY TEXT
    // =========================================================

    @Transactional
    public InboxMessageDto reply(
            Long companyId,
            String phone,
            String text
    ) {

        Company company = getWhatsappCompany(companyId);

        WhatsappEntity lastIn = requireOpenWindow(companyId, phone);

        if (text == null || text.isBlank()) {
            throw new IllegalArgumentException("Message cannot be empty.");
        }

        WhatsappEntity out = new WhatsappEntity();

        out.setCompany(company);
        out.setRecipientName(lastIn.getRecipientName());
        out.setRecipientPhone(phone);
        out.setMessage(text);
        out.setMessageType("TEXT");
        out.setDirection("OUTBOUND");
        out.setStatus("PROCESSING");

        try {

            out.setWhatsappMessageId(
                    client.sendText(company, phone, text)
            );

            out.setStatus("SENT");
            out.setSentAt(currentTime());

        } catch (Exception e) {

            log.error("WhatsApp text reply failed", e);

            out.setStatus("FAILED");
            out.setErrorMessage(errorMessage(e));
        }

        return toDto(repo.save(out));
    }

    // =========================================================
    // REPLY WITH MEDIA
    // =========================================================

    @Transactional
    public InboxMessageDto replyMedia(
            Long companyId,
            String phone,
            MultipartFile file,
            String caption
    ) {

        Company company = getWhatsappCompany(companyId);

        WhatsappEntity lastIn = requireOpenWindow(companyId, phone);

        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Please select a file.");
        }

        String mime = file.getContentType() == null
                ? ""
                : file.getContentType().toLowerCase().split(";")[0].trim();

        String originalFilename = file.getOriginalFilename() == null
                ? "file"
                : file.getOriginalFilename();

        String messageType;
        long maxSize;

        if (mime.equals("image/jpeg") || mime.equals("image/png")) {

            messageType = "IMAGE";
            maxSize = MAX_IMAGE;

        } else if (mime.startsWith("audio/")) {

            messageType = "AUDIO";
            maxSize = MAX_AUDIO;

        } else if (mime.equals("video/mp4")
                || mime.equals("video/3gpp")) {

            messageType = "VIDEO";
            maxSize = MAX_VIDEO;

        } else if (mime.equals("application/pdf")
                || mime.equals("application/msword")
                || mime.equals("application/vnd.openxmlformats-officedocument.wordprocessingml.document")
                || mime.equals("application/vnd.ms-excel")
                || mime.equals("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
                || mime.equals("text/plain")) {

            messageType = "DOCUMENT";
            maxSize = MAX_DOCUMENT;

        } else {

            throw new IllegalArgumentException(
                    "Unsupported file type: " + mime
            );
        }

        if (file.getSize() > maxSize) {

            throw new IllegalArgumentException(
                    messageType + " file exceeds the allowed size."
            );
        }

        WhatsappEntity out = new WhatsappEntity();

        out.setCompany(company);
        out.setRecipientName(lastIn.getRecipientName());
        out.setRecipientPhone(phone);
        out.setMessage(caption);
        out.setMessageType(messageType);
        out.setMimeType(mime);
        out.setDirection("OUTBOUND");
        out.setStatus("PROCESSING");

        String currentStage = "READING_MEDIA";

        try {

            byte[] data = file.getBytes();

            log.info(
                    "INBOX MEDIA RECEIVED: companyId={}, phone={}, filename={}, MIME={}, size={} bytes",
                    companyId,
                    phone,
                    originalFilename,
                    mime,
                    data.length
            );

            String uploadMime = mime;

            // AUDIO CONVERSION
            if ("AUDIO".equals(messageType)) {

                currentStage = "CONVERTING_AUDIO";

                data = toOggOpus(data, mime);

                log.info(
                        "AUDIO CONVERSION SUCCESS: outputMime=audio/ogg, outputSize={} bytes",
                        data.length
                );

                mime = "audio/ogg";
                uploadMime = "audio/ogg";
                originalFilename = "voice.ogg";

                out.setMimeType("audio/ogg");
            }

            // UPLOAD MEDIA TO META
            currentStage = "UPLOADING_MEDIA";

            String mediaId = client.uploadMedia(
                    company,
                    data,
                    uploadMime,
                    originalFilename
            );

            log.info(
                    "WHATSAPP MEDIA UPLOAD SUCCESS: companyId={}, mediaId={}",
                    companyId,
                    mediaId
            );

            out.setMediaId(mediaId);

            // SEND MEDIA MESSAGE
            currentStage = "SENDING_" + messageType;

            String whatsappMessageId;

            switch (messageType) {

                case "IMAGE":

                    whatsappMessageId = client.sendImage(
                            company,
                            phone,
                            mediaId,
                            caption
                    );

                    break;

                case "AUDIO":

                    whatsappMessageId = client.sendAudio(
                            company,
                            phone,
                            mediaId
                    );

                    break;

                case "VIDEO":

                    whatsappMessageId = client.sendVideo(
                            company,
                            phone,
                            mediaId,
                            caption
                    );

                    break;

                case "DOCUMENT":

                    whatsappMessageId = client.sendDocument(
                            company,
                            phone,
                            mediaId,
                            originalFilename,
                            caption
                    );

                    break;

                default:

                    throw new IllegalStateException(
                            "Unsupported message type: " + messageType
                    );
            }

            out.setWhatsappMessageId(whatsappMessageId);
            out.setStatus("SENT");
            out.setSentAt(currentTime());

        } catch (Exception e) {

            log.error(
                    "WhatsApp media operation failed. "
                            + "Stage={}, CompanyId={}, Phone={}, Type={}, MIME={}, "
                            + "File={}, Size={}, MediaId={}",
                    currentStage,
                    companyId,
                    phone,
                    messageType,
                    mime,
                    originalFilename,
                    file.getSize(),
                    out.getMediaId(),
                    e
            );

            out.setStatus("FAILED");
            out.setErrorMessage(currentStage + ": " + errorMessage(e));
        }

        return toDto(repo.save(out));
    }

    // =========================================================
    // DOWNLOAD MEDIA
    // =========================================================

    public WhatsappClient.MediaFile media(
            Long companyId,
            String mediaId
    ) {

        Company company = getWhatsappCompany(companyId);

        return client.downloadMedia(company, mediaId);
    }

    // =========================================================
    // SEND TEMPLATE
    // =========================================================

    @Transactional
    public InboxMessageDto sendTemplate(
            Long companyId,
            String phone,
            InboxTemplateRequestDto request
    ) {

        if (phone == null || phone.isBlank()) {

            throw new IllegalArgumentException(
                    "Recipient phone number is required."
            );
        }

        Company company = getWhatsappCompany(companyId);

        if (request == null || request.getTemplateId() == null) {

            throw new IllegalArgumentException(
                    "Please select a template."
            );
        }

        TemplateEntity template = templateRepo.findById(
                        request.getTemplateId()
                )
                .orElseThrow(() -> new IllegalArgumentException(
                        "Template not found."
                ));

        if (!"APPROVED".equalsIgnoreCase(template.getStatus())) {

            throw new IllegalStateException(
                    "Only approved WhatsApp templates can be sent."
            );
        }

        String templateName = template.getName();
        String language = template.getLanguage();

        String headerType = template.getHeaderType() == null
                ? "NONE"
                : template.getHeaderType().trim().toUpperCase();

        if (request.getTemplateName() != null
                && !request.getTemplateName().isBlank()
                && !templateName.equals(request.getTemplateName())) {

            throw new IllegalArgumentException(
                    "The selected template does not match the request."
            );
        }

        if (request.getLanguage() != null
                && !request.getLanguage().isBlank()
                && !language.equals(request.getLanguage())) {

            throw new IllegalArgumentException(
                    "The selected template language does not match."
            );
        }

        List<String> parameters = request.getParameters() == null
                ? List.of()
                : request.getParameters();

        int expectedParameters = template.getVariableCount();

        if (parameters.size() != expectedParameters) {

            throw new IllegalArgumentException(
                    "This template requires "
                            + expectedParameters
                            + " body parameter(s), but received "
                            + parameters.size()
                            + "."
            );
        }

        for (String parameter : parameters) {

            if (parameter == null || parameter.isBlank()) {

                throw new IllegalArgumentException(
                        "Template parameter values cannot be empty."
                );
            }
        }

        String headerMediaUrl = template.getHeaderMediaUrl();

        if (List.of("IMAGE", "VIDEO", "DOCUMENT").contains(headerType)
                && (headerMediaUrl == null || headerMediaUrl.isBlank())) {

            throw new IllegalStateException(
                    "The template has a "
                            + headerType
                            + " header, but its saved media URL is missing."
            );
        }

        if ("LOCATION".equals(headerType)) {

            throw new IllegalStateException(
                    "LOCATION template headers are not supported by the current Inbox sender."
            );
        }

        // COMPANY-SPECIFIC RECIPIENT LOOKUP
        String recipientName = repo
                .findFirstByCompany_IdAndRecipientPhoneAndDirectionOrderByCreatedAtDesc(
                        company.getId(),
                        phone,
                        "INBOUND"
                )
                .map(WhatsappEntity::getRecipientName)
                .orElse(phone);

        WhatsappEntity out = new WhatsappEntity();

        out.setCompany(company);
        out.setRecipientName(recipientName);
        out.setRecipientPhone(phone);
        out.setDirection("OUTBOUND");
        out.setMessageType("TEMPLATE");
        out.setTemplateName(templateName);
        out.setLanguageCode(language);
        out.setTemplateParams(mapper.valueToTree(parameters).toString());
        out.setHeaderType(headerType);
        out.setHeaderMediaUrl(headerMediaUrl);
        out.setHeaderText(template.getHeaderText());
        out.setFooterText(template.getFooterText());
        out.setButtonsJson(template.getButtonsJson());

        out.setMimeType(
                "IMAGE".equals(headerType) ? "image/jpeg"
                        : "VIDEO".equals(headerType) ? "video/mp4"
                        : "DOCUMENT".equals(headerType) ? "application/pdf"
                        : null
        );

        out.setMessage(render(template.getBody(), parameters));
        out.setStatus("PROCESSING");

        try {

            String messageId = client.sendTemplate(
                    company,
                    phone,
                    templateName,
                    language,
                    parameters,
                    headerType,
                    headerMediaUrl
            );

            out.setWhatsappMessageId(messageId);
            out.setStatus("SENT");
            out.setSentAt(currentTime());

        } catch (Exception ex) {

            log.error("WhatsApp template sending failed", ex);

            out.setStatus("FAILED");
            out.setErrorMessage(errorMessage(ex));
        }

        return toDto(repo.save(out));
    }

    // =========================================================
    // CONVERT AUDIO TO OGG OPUS
    // =========================================================

    private byte[] toOggOpus(
            byte[] input,
            String mime
    ) throws IOException, InterruptedException {

        if (input == null || input.length == 0) {

            throw new IllegalArgumentException(
                    "Audio file is empty."
            );
        }

        String ext = mime.contains("webm") ? ".webm"
                : mime.contains("mp4") ? ".m4a"
                : mime.contains("mpeg") ? ".mp3"
                : mime.contains("wav") ? ".wav"
                : mime.contains("aac") ? ".aac"
                : mime.contains("ogg") ? ".ogg"
                : ".audio";

        Path in = Files.createTempFile("voice-in-", ext);
        Path out = Files.createTempFile("voice-out-", ".ogg");

        try {

            Files.write(in, input);

            Process process = new ProcessBuilder(
                    "ffmpeg",
                    "-y",
                    "-hide_banner",
                    "-loglevel", "error",
                    "-i", in.toString(),
                    "-vn", "-sn", "-dn",
                    "-map", "0:a:0",
                    "-map_metadata", "-1",
                    "-c:a", "libopus",
                    "-application", "voip",
                    "-b:a", "32k",
                    "-ar", "48000",
                    "-ac", "1",
                    "-frame_duration", "20",
                    "-fflags", "+bitexact",
                    "-flags:a", "+bitexact",
                    "-f", "ogg",
                    out.toString()
            )
                    .redirectErrorStream(true)
                    .start();

            ByteArrayOutputStream processLog =
                    new ByteArrayOutputStream();

            Thread logReader = new Thread(() -> {

                try {

                    process.getInputStream().transferTo(processLog);

                } catch (IOException ignored) {
                    // Process output logging only.
                }
            });

            logReader.start();

            boolean completed = process.waitFor(
                    30,
                    TimeUnit.SECONDS
            );

            if (!completed) {

                process.destroyForcibly();
                process.waitFor();

                throw new IllegalStateException(
                        "Audio conversion timed out."
                );
            }

            logReader.join(2000);

            String ffmpegLog = new String(
                    processLog.toByteArray(),
                    StandardCharsets.UTF_8
            );

            if (process.exitValue() != 0) {

                throw new IllegalStateException(
                        "FFmpeg conversion failed: " + ffmpegLog
                );
            }

            byte[] converted = Files.readAllBytes(out);

            if (converted.length == 0) {

                throw new IllegalStateException(
                        "FFmpeg generated an empty audio file."
                );
            }

            if (converted.length > MAX_AUDIO) {

                throw new IllegalArgumentException(
                        "Converted audio exceeds the 16 MB limit."
                );
            }

            // Sanity check: a valid Ogg Opus file starts with "OggS" and the
            // first page contains "OpusHead" at byte offset 28.
            boolean oggHeader = converted.length > 36
                    && converted[0] == 'O' && converted[1] == 'g'
                    && converted[2] == 'g' && converted[3] == 'S';

            String opusHead = converted.length > 36
                    ? new String(converted, 28, 8, StandardCharsets.US_ASCII)
                    : "";

            log.info(
                    "OGG CHECK: size={}, oggHeader={}, opusHead={}",
                    converted.length,
                    oggHeader,
                    opusHead
            );

            if (!oggHeader || !"OpusHead".equals(opusHead)) {

                throw new IllegalStateException(
                        "FFmpeg output is not a valid Ogg Opus file. ffmpeg log: "
                                + ffmpegLog
                );
            }

            return converted;

        } finally {

            Files.deleteIfExists(in);
            Files.deleteIfExists(out);
        }
    }

    // =========================================================
    // MESSAGE PREVIEW
    // =========================================================

    private String preview(WhatsappEntity m) {

        if (m.getMessage() != null && !m.getMessage().isBlank()) {
            return m.getMessage();
        }

        return m.getTemplateName() != null
                ? "[template] " + m.getTemplateName()
                : "[" + m.getMessageType() + "]";
    }

    // =========================================================
    // RENDER TEMPLATE BODY
    // =========================================================

    private String render(
            String body,
            List<String> parameters
    ) {

        String result = body == null ? "" : body;

        for (int i = 0; i < parameters.size(); i++) {

            result = result.replace(
                    "{{" + (i + 1) + "}}",
                    parameters.get(i)
            );
        }

        return result;
    }

    // =========================================================
    // ERROR MESSAGE
    // =========================================================

    private String errorMessage(Exception e) {

        String message = e.getMessage();

        if (message == null || message.isBlank()) {
            return e.getClass().getSimpleName();
        }

        return message;
    }

    // =========================================================
    // TEMPLATE BUTTONS
    // =========================================================

    private List<InboxButtonDto> buttons(WhatsappEntity m) {

        String json = m.getButtonsJson();

        if (json == null || json.isBlank()) {
            return List.of();
        }

        try {

            return mapper.readValue(
                    json,
                    new TypeReference<List<InboxButtonDto>>() {}
            );

        } catch (Exception e) {

            log.warn(
                    "Unable to parse WhatsApp template buttons for message ID {}",
                    m.getId(),
                    e
            );

            return List.of();
        }
    }

    // =========================================================
    // ENTITY TO DTO
    // =========================================================

    private InboxMessageDto toDto(WhatsappEntity m) {

        return new InboxMessageDto(
                m.getId(),
                m.getDirection(),
                preview(m),
                m.getStatus(),
                m.getTemplateName(),
                m.getMessageType(),
                m.getErrorMessage(),
                m.getCreatedAt(),
                m.getMediaId(),
                m.getMimeType(),
                m.getHeaderType(),
                m.getHeaderMediaUrl(),
                m.getHeaderText(),
                m.getFooterText(),
                buttons(m)
        );
    }
}