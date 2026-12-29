
package com.example.whatsapp.controller;

import com.example.whatsapp.dto.inbox.*;
import com.example.whatsapp.entity.UserEntity;
import com.example.whatsapp.security.CurrentUser;
import com.example.whatsapp.service.ConversationAssignmentService;
import com.example.whatsapp.service.InboxService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/inbox")
@RequiredArgsConstructor
public class InboxController {

    private final InboxService service;
    private final ConversationAssignmentService assignments;
    private final CurrentUser currentUser;

    private UserEntity authenticatedUser() {

        UserEntity user = currentUser.get();

        if (user == null || user.getId() == null) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Authenticated user not found. Please login again."
            );
        }

        return user;
    }

    @GetMapping("/conversations")
    public List<ConversationDto> conversations(
            @RequestParam Long companyId
    ) {
        UserEntity user = authenticatedUser();

        return service.conversations(companyId, user);
    }

    @PostMapping("/conversations/{phone}/claim")
    public ResponseEntity<?> claim(
            @PathVariable String phone,
            @RequestParam Long companyId
    ) {
        UserEntity user = authenticatedUser();

        return ResponseEntity.ok(
                assignments.claimByUserId(
                        user.getId(),
                        companyId,
                        phone
                )
        );
    }

    @DeleteMapping("/conversations/{phone}")
    public ResponseEntity<Void> deleteConversation(
            @PathVariable String phone,
            @RequestParam Long companyId
    ) {

        UserEntity user = authenticatedUser();

        service.deleteConversation(
                companyId,
                phone,
                user
        );

        return ResponseEntity.noContent().build();
    }

    @PostMapping("/conversations/{phone}/assign")
    public ResponseEntity<Void> assign(
            @PathVariable String phone,
            @RequestParam Long companyId,
            @Valid @RequestBody AssignRequestDto body
    ) {

        UserEntity user = authenticatedUser();

        assignments.assign(
                user,
                companyId,
                phone,
                body.staffId()
        );

        return ResponseEntity.ok().build();
    }

    @PostMapping("/conversations/{phone}/unassign")
    public ResponseEntity<Void> unassign(
            @PathVariable String phone,
            @RequestParam Long companyId
    ) {

        UserEntity user = authenticatedUser();

        assignments.unassign(
                user,
                companyId,
                phone
        );

        return ResponseEntity.noContent().build();
    }

    @GetMapping("/staff")
    public List<StaffOptionDto> staff(
            @RequestParam Long companyId
    ) {

        UserEntity user = authenticatedUser();

        return assignments.staffOptions(
                user,
                companyId
        );
    }

    @GetMapping("/conversations/{phone}/messages")
    public List<InboxMessageDto> messages(
            @RequestParam Long companyId,
            @PathVariable String phone
    ) {

        UserEntity user = authenticatedUser();

        return service.messages(
                companyId,
                phone,
                user
        );
    }

    @PostMapping("/conversations/{phone}/read")
    public ResponseEntity<Void> markRead(
            @RequestParam Long companyId,
            @PathVariable String phone
    ) {

        UserEntity user = authenticatedUser();

        service.markRead(
                companyId,
                phone,
                user
        );

        return ResponseEntity.noContent().build();
    }

    @PostMapping("/conversations/{phone}/reply")
    public InboxMessageDto reply(
            @PathVariable String phone,
            @Valid @RequestBody ReplyRequest req
    ) {

        UserEntity user = authenticatedUser();

        return service.reply(
                req.companyId(),
                phone,
                req.message(),
                user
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

        UserEntity user = authenticatedUser();

        return service.replyMedia(
                companyId,
                phone,
                file,
                caption,
                user
        );
    }

    @GetMapping("/media/{mediaId}")
    public ResponseEntity<byte[]> media(
            @RequestParam Long companyId,
            @PathVariable String mediaId
    ) {

        UserEntity user = authenticatedUser();

        var file = service.media(
                companyId,
                mediaId,
                user
        );

        MediaType mediaType;

        try {
            mediaType = MediaType.parseMediaType(
                    file.mimeType()
            );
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

        UserEntity user = authenticatedUser();

        return ResponseEntity.ok(
                service.sendTemplate(
                        request.getCompanyId(),
                        phone,
                        request,
                        user
                )
        );
    }
}
