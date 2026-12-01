package com.example.whatsapp.service;

import com.example.whatsapp.client.WhatsappClient;
import com.example.whatsapp.dto.inbox.*;
import com.example.whatsapp.entity.Company;
import com.example.whatsapp.entity.ConversationAssignment;
import com.example.whatsapp.entity.Roles;
import com.example.whatsapp.entity.TemplateEntity;
import com.example.whatsapp.entity.UserEntity;
import com.example.whatsapp.entity.WhatsappEntity;
import com.example.whatsapp.repository.CompanyRepository;
import com.example.whatsapp.repository.TemplateRepository;
import com.example.whatsapp.repository.WhatsappRepository;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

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
    private final ConversationAssignmentService assignments;

    private final Clock clock = Clock.systemDefaultZone();

    private LocalDateTime currentTime() {
        return LocalDateTime.now(clock);
    }


    @Transactional(readOnly = true)
    public List<ConversationDto> conversations(
            Long companyId,
            UserEntity viewer
    ) {

        // 1. Validate authenticated user
        if (viewer == null || viewer.getId() == null) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Authenticated user not found. Please login again."
            );
        }

        // 2. Validate company and WhatsApp configuration
        Company company = getWhatsappCompany(companyId);

        // 3. Validate user belongs to the requested company
        if (viewer.getCompany() == null
                || viewer.getCompany().getId() == null
                || !viewer.getCompany().getId().equals(company.getId())) {

            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "You do not belong to this company."
            );
        }

        // 4. Identify manager
        boolean manager = Roles.isManager(viewer);

        // 5. Get conversation assignments
        Map<String, ConversationAssignment> assigned =
                assignments.mapForCompany(companyId);

        // 6. Get unread message counts
        Map<String, Long> unread = new HashMap<>();

        for (Object[] r : repo.unreadCounts(companyId)) {

            unread.put(
                    (String) r[0],
                    ((Number) r[1]).longValue()
            );
        }

        // 7. Get latest inbound message times
        Map<String, LocalDateTime> lastInbound = new HashMap<>();

        for (Object[] r : repo.lastInboundTimes(companyId)) {

            lastInbound.put(
                    (String) r[0],
                    (LocalDateTime) r[1]
            );
        }

        // 8. Get latest conversation per phone number
        return repo.findLatestPerPhone(companyId)
                .stream()

                // 9. Apply MANAGER / STAFF visibility
                .filter(m -> {

                    if (manager) {
                        // MANAGER can see every company conversation
                        return true;
                    }

                    ConversationAssignment assignment =
                            assigned.get(m.getRecipientPhone());

                    // STAFF can see:
                    // 1. Unassigned conversations
                    // 2. Conversations assigned to themselves
                    return assignment == null
                            || (assignment.getAssignedTo() != null
                            && assignment.getAssignedTo().getId() != null
                            && assignment.getAssignedTo().getId()
                            .equals(viewer.getId()));
                })

                // 10. Convert to ConversationDto
                .map(m -> {

                    String phone = m.getRecipientPhone();

                    LocalDateTime inboundTime =
                            lastInbound.get(phone);

                    LocalDateTime expiresAt =
                            inboundTime == null
                                    ? null
                                    : inboundTime.plusHours(WINDOW_HOURS);

                    ConversationAssignment assignment =
                            assigned.get(phone);

                    Long assignedToId =
                            assignment != null
                                    && assignment.getAssignedTo() != null
                                    ? assignment.getAssignedTo().getId()
                                    : null;

                    String assignedToName =
                            assignment != null
                                    && assignment.getAssignedTo() != null
                                    ? assignment.getAssignedTo().getName()
                                    : null;

                    return new ConversationDto(
                            phone,
                            m.getRecipientName(),
                            preview(m),
                            m.getCreatedAt(),
                            m.getDirection(),
                            unread.getOrDefault(phone, 0L),
                            inboundTime,
                            expiresAt,
                            assignedToId,
                            assignedToName
                    );
                })

                // 11. Sort latest conversations first
                .sorted(
                        Comparator.comparing(
                                ConversationDto::lastMessageAt,
                                Comparator.nullsLast(
                                        Comparator.naturalOrder()
                                )
                        ).reversed()
                )

                .toList();
    }


    @Transactional(readOnly = true)
    public List<InboxMessageDto> messages(
            Long companyId,
            String phone,
            UserEntity viewer
    ) {

        getWhatsappCompany(companyId);
        assignments.assertCanView(viewer, companyId, phone);

        return repo.findByCompany_IdAndRecipientPhoneOrderByCreatedAtAsc(
                        companyId,
                        phone
                )
                .stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional
    public void markRead(Long companyId, String phone, UserEntity viewer) {

        getWhatsappCompany(companyId);
        assignments.assertCanView(viewer, companyId, phone);

        repo.markConversationRead(companyId, phone);
    }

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

    @Transactional
    public InboxMessageDto reply(
            Long companyId,
            String phone,
            String text,
            UserEntity viewer
    ) {

        Company company = getWhatsappCompany(companyId);
        assignments.assertCanReply(viewer, companyId, phone);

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

    @Transactional
    public InboxMessageDto replyMedia(
            Long companyId,
            String phone,
            MultipartFile file,
            String caption,
            UserEntity viewer
    ) {

        Company company = getWhatsappCompany(companyId);
        assignments.assertCanReply(viewer, companyId, phone);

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
            currentStage = "SENDING_" + messageType;

            String whatsappMessageId;

            switch (messageType) {

                case "IMAGE":
                    whatsappMessageId = client.sendImage(
                            company, phone, mediaId, caption);
                    break;

                case "AUDIO":
                    whatsappMessageId = client.sendAudio(
                            company, phone, mediaId);
                    break;

                case "VIDEO":
                    whatsappMessageId = client.sendVideo(
                            company, phone, mediaId, caption);
                    break;

                case "DOCUMENT":
                    whatsappMessageId = client.sendDocument(
                            company, phone, mediaId, originalFilename, caption);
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

    @Transactional(readOnly = true)
    public WhatsappClient.MediaFile media(
            Long companyId,
            String mediaId,
            UserEntity viewer
    ) {

        Company company = getWhatsappCompany(companyId);

        WhatsappEntity owner = repo
                .findFirstByCompany_IdAndMediaId(companyId, mediaId)
                .orElse(null);

        if (owner != null) {
            assignments.assertCanView(viewer, companyId, owner.getRecipientPhone());

        } else if (Roles.isManager(viewer)) {
            assignments.assertCanView(viewer, companyId, "");

        } else {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Media not available");
        }

        return client.downloadMedia(company, mediaId);
    }

    @Transactional
    public InboxMessageDto sendTemplate(
            Long companyId,
            String phone,
            InboxTemplateRequestDto request,
            UserEntity viewer
    ) {

        if (phone == null || phone.isBlank()) {

            throw new IllegalArgumentException(
                    "Recipient phone number is required."
            );
        }

        Company company = getWhatsappCompany(companyId);
        assignments.assertCanReply(viewer, companyId, phone);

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

    private String preview(WhatsappEntity m) {

        if (m.getMessage() != null && !m.getMessage().isBlank()) {
            return m.getMessage();
        }

        return m.getTemplateName() != null
                ? "[template] " + m.getTemplateName()
                : "[" + m.getMessageType() + "]";
    }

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

    private String errorMessage(Exception e) {

        String message = e.getMessage();

        if (message == null || message.isBlank()) {
            return e.getClass().getSimpleName();
        }

        return message;
    }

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