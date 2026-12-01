
package com.example.whatsapp.controller;

import com.example.whatsapp.dto.inbox.*;
import com.example.whatsapp.entity.UserEntity;
import com.example.whatsapp.security.CurrentUser;
import com.example.whatsapp.service.ConversationAssignmentService;
import com.example.whatsapp.service.InboxService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequestMapping("/api/inbox")
@RequiredArgsConstructor
public class InboxController {

    private final InboxService service;
    private final ConversationAssignmentService assignments;
    private final CurrentUser currentUser;

    // Conversations
    @GetMapping("/conversations")
    public List<ConversationDto> conversations(
            @RequestParam Long companyId
    ) {
        return service.conversations(companyId, currentUser.get());
    }

    @PostMapping("/conversations/{phone}/claim")
    public ResponseEntity<?> claim(
            @PathVariable String phone,
            @RequestParam Long companyId,
            @RequestParam Long userId
    ) {
        return ResponseEntity.ok(
                assignments.claimByUserId(
                        userId,
                        companyId,
                        phone
                )
        );
    }

    // Assign conversation
    @PostMapping("/conversations/{phone}/assign")
    public ResponseEntity<Void> assign(
            @PathVariable String phone,
            @RequestParam Long companyId,
            @RequestBody AssignRequestDto body,
            @AuthenticationPrincipal UserEntity loggedInUser
    ) {
        assignments.assign(
                loggedInUser,
                companyId,
                phone,
                body.staffId()
        );

        return ResponseEntity.ok().build();
    }

    // Unassign conversation
    @PostMapping("/conversations/{phone}/unassign")
    public ResponseEntity<Void> unassign(
            @PathVariable String phone,
            @RequestParam Long companyId,
            @AuthenticationPrincipal UserEntity loggedInUser
    ) {
        assignments.unassign(loggedInUser, companyId, phone);
        return ResponseEntity.noContent().build();
    }

    // Staff options
    @GetMapping("/staff")
    public List<StaffOptionDto> staff(
            @RequestParam Long companyId,
            @AuthenticationPrincipal UserEntity loggedInUser
    ) {
        return assignments.staffOptions(loggedInUser, companyId);
    }

    // Messages
    @GetMapping("/conversations/{phone}/messages")
    public List<InboxMessageDto> messages(
            @RequestParam Long companyId,
            @PathVariable String phone
    ) {
        return service.messages(companyId, phone, currentUser.get());
    }

    // Mark read
    @PostMapping("/conversations/{phone}/read")
    public ResponseEntity<Void> markRead(
            @RequestParam Long companyId,
            @PathVariable String phone
    ) {
        service.markRead(companyId, phone, currentUser.get());
        return ResponseEntity.noContent().build();
    }

    // Text reply
    @PostMapping("/conversations/{phone}/reply")
    public InboxMessageDto reply(
            @PathVariable String phone,
            @Valid @RequestBody ReplyRequest req
    ) {
        return service.reply(
                req.companyId(),
                phone,
                req.message(),
                currentUser.get()
        );
    }

    // Media reply
    @PostMapping(
            value = "/conversations/{phone}/reply-media",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE
    )
    public InboxMessageDto replyMedia(
            @PathVariable String phone,
            @RequestParam Long companyId,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "caption", required = false) String caption
    ) {
        return service.replyMedia(
                companyId,
                phone,
                file,
                caption,
                currentUser.get()
        );
    }

    // Media download
    @GetMapping("/media/{mediaId}")
    public ResponseEntity<byte[]> media(
            @RequestParam Long companyId,
            @PathVariable String mediaId
    ) {
        var file = service.media(companyId, mediaId, currentUser.get());

        MediaType mediaType;

        try {
            mediaType = MediaType.parseMediaType(file.mimeType());
        } catch (Exception e) {
            mediaType = MediaType.APPLICATION_OCTET_STREAM;
        }

        return ResponseEntity.ok()
                .contentType(mediaType)
                .header(
                        HttpHeaders.CACHE_CONTROL,
                        "private, max-age=3600"
                )
                .body(file.data());
    }

    // Send template
    @PostMapping("/conversations/{phone}/send-template")
    public ResponseEntity<InboxMessageDto> sendTemplate(
            @PathVariable String phone,
            @Valid @RequestBody InboxTemplateRequestDto request
    ) {
        return ResponseEntity.ok(
                service.sendTemplate(
                        request.getCompanyId(),
                        phone,
                        request,
                        currentUser.get()
                )
        );
    }
}
