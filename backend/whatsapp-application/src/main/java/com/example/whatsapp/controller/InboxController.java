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

    @GetMapping("/conversations")
    public List<ConversationDto> conversations(
            @RequestParam Long companyId
    ) {
        return service.conversations(companyId, currentUser.get());
    }
    @PostMapping("/conversations/{phone}/claim")
    public ResponseEntity<Void> claim(@PathVariable String phone,
                                      @RequestParam Long companyId,
                                      @AuthenticationPrincipal UserEntity currentUser) {
        assignments.claim(currentUser, companyId, phone);
        return ResponseEntity.ok().build();
    }

    @PostMapping("/conversations/{phone}/assign")
    public ResponseEntity<Void> assign(@PathVariable String phone,
                                       @RequestParam Long companyId,
                                       @RequestBody AssignRequestDto body,
                                       @AuthenticationPrincipal UserEntity currentUser) {
        assignments.assign(currentUser, companyId, phone, body.staffId());
        return ResponseEntity.ok().build();
    }

    @PostMapping("/conversations/{phone}/unassign")
    public ResponseEntity<Void> unassign(@PathVariable String phone,
                                         @RequestParam Long companyId,
                                         @AuthenticationPrincipal UserEntity currentUser) {
        assignments.unassign(currentUser, companyId, phone);
        return ResponseEntity.ok().build();
    }

    @GetMapping("/staff")
    public List<StaffOptionDto> staff(@RequestParam Long companyId,
                                      @AuthenticationPrincipal UserEntity currentUser) {
        return assignments.staffOptions(currentUser, companyId);
    }


    @GetMapping("/conversations/{phone}/messages")
    public List<InboxMessageDto> messages(
            @RequestParam Long companyId,
            @PathVariable String phone
    ) {
        return service.messages(companyId, phone, currentUser.get());
    }

    @PostMapping("/conversations/{phone}/read")
    public ResponseEntity<Void> markRead(
            @RequestParam Long companyId,
            @PathVariable String phone
    ) {
        service.markRead(companyId, phone, currentUser.get());
        return ResponseEntity.noContent().build();
    }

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

    @PostMapping("/conversations/{phone}/assign")
    public ResponseEntity<Void> assign(
            @RequestParam Long companyId,
            @PathVariable String phone,
            @RequestBody AssignRequestDto req
    ) {
        assignments.assign(currentUser.get(), companyId, phone, req.staffId());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/conversations/{phone}/claim")
    public ResponseEntity<Void> claim(
            @RequestParam Long companyId,
            @PathVariable String phone
    ) {
        assignments.claim(currentUser.get(), companyId, phone);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/conversations/{phone}/unassign")
    public ResponseEntity<Void> unassign(
            @RequestParam Long companyId,
            @PathVariable String phone
    ) {
        assignments.unassign(currentUser.get(), companyId, phone);
        return ResponseEntity.noContent().build();
    }
}