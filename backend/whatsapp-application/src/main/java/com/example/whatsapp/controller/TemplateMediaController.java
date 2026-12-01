package com.example.whatsapp.controller;

import java.time.Duration;

import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import com.example.whatsapp.service.GarageStorageService;

import lombok.RequiredArgsConstructor;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;

@RestController
@RequiredArgsConstructor
public class TemplateMediaController {

    private final GarageStorageService storage;

    // Returning a Resource lets Spring handle HTTP Range requests,
    // which browsers need to play/seek video.
    @GetMapping("/public/template-media/{filename:.+}")
    public ResponseEntity<Resource> get(@PathVariable String filename) {

        if (!filename.matches("[A-Za-z0-9-]{36}\\.(jpg|png|mp4|3gp)")) {
            return ResponseEntity.badRequest().build();
        }

        try {
            byte[] data = storage.getObjectBytes("template-media/" + filename);

            MediaType type;

            if (filename.endsWith(".png")) {
                type = MediaType.IMAGE_PNG;
            } else if (filename.endsWith(".mp4")) {
                type = MediaType.parseMediaType("video/mp4");
            } else if (filename.endsWith(".3gp")) {
                type = MediaType.parseMediaType("video/3gpp");
            } else {
                type = MediaType.IMAGE_JPEG;
            }

            return ResponseEntity.ok()
                    .contentType(type)
                    .header("X-Content-Type-Options", "nosniff")
                    .header("Accept-Ranges", "bytes")
                    .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePublic())
                    .body(new ByteArrayResource(data));

        } catch (NoSuchKeyException e) {
            return ResponseEntity.notFound().build();
        }
    }
}