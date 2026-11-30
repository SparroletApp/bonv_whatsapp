package com.example.whatsapp.controller;

import com.example.whatsapp.service.GarageStorageService;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import software.amazon.awssdk.services.s3.model.NoSuchKeyException;

import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

@RestController
@RequiredArgsConstructor
@Slf4j
public class BotMediaController {

    private final GarageStorageService garageStorage;

    private static final long MAX_IMAGE_SIZE = 5L * 1024 * 1024;

    private static final Pattern FILENAME_PATTERN = Pattern.compile(
            "^[a-fA-F0-9-]{36}\\.(jpg|png)$"
    );

    /**
     * Upload an image for a Bot Builder image node.
     */
    @PostMapping(
            value = "/api/bot-media/upload",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE
    )
    public ResponseEntity<?> uploadImage(
            @RequestParam("file") MultipartFile file
    ) {

        try {

            if (file == null || file.isEmpty()) {
                return ResponseEntity.badRequest().body(
                        Map.of("status", 400, "message", "Please select an image")
                );
            }

            if (file.getSize() > MAX_IMAGE_SIZE) {
                return ResponseEntity.badRequest().body(
                        Map.of(
                                "status", 400,
                                "message", "Image must not exceed 5 MB"
                        )
                );
            }

            String contentType = file.getContentType();

            if (contentType == null ||
                    !contentType.equalsIgnoreCase("image/jpeg") &&
                            !contentType.equalsIgnoreCase("image/png")) {

                return ResponseEntity.badRequest().body(
                        Map.of(
                                "status", 400,
                                "message", "Only JPG and PNG images are allowed"
                        )
                );
            }

            String objectKey = garageStorage.uploadImage(
                    file,
                    "bot-media"
            );

            String publicUrl = garageStorage.getPublicUrl(
                    objectKey,
                    "bot-media"
            );

            log.info("Bot Builder image uploaded: {}", objectKey);

            return ResponseEntity.ok(
                    Map.of(
                            "status", 200,
                            "message", "Image uploaded successfully",
                            "url", publicUrl,
                            "filename", objectKey.substring(
                                    objectKey.lastIndexOf('/') + 1
                            )
                    )
            );

        } catch (IllegalArgumentException ex) {

            return ResponseEntity.badRequest().body(
                    Map.of(
                            "status", 400,
                            "message", ex.getMessage()
                    )
            );

        } catch (Exception ex) {

            log.error("Bot Builder image upload failed", ex);

            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(
                    Map.of(
                            "status", 500,
                            "message", "Failed to upload image: " + ex.getMessage()
                    )
            );
        }
    }

    /**
     * Public image endpoint.
     */
    @GetMapping("/public/bot-media/{filename:.+}")
    public ResponseEntity<byte[]> getImage(
            @PathVariable String filename
    ) {

        if (!FILENAME_PATTERN.matcher(filename).matches()) {
            return ResponseEntity.badRequest().build();
        }

        try {

            String objectKey = "bot-media/" + filename;

            byte[] data = garageStorage.getObjectBytes(objectKey);

            MediaType mediaType = filename.toLowerCase().endsWith(".png")
                    ? MediaType.IMAGE_PNG
                    : MediaType.IMAGE_JPEG;

            return ResponseEntity.ok()
                    .contentType(mediaType)
                    .header("X-Content-Type-Options", "nosniff")
                    .cacheControl(
                            CacheControl.maxAge(Duration.ofDays(30)).cachePublic()
                    )
                    .body(data);

        } catch (NoSuchKeyException ex) {

            return ResponseEntity.notFound().build();

        } catch (Exception ex) {

            log.error("Failed to retrieve Bot Builder image: {}", filename, ex);

            return ResponseEntity.internalServerError().build();
        }
    }
}