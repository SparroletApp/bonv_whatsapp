
package com.example.whatsapp.service;

import java.io.IOException;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import lombok.RequiredArgsConstructor;

import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

@Service
@RequiredArgsConstructor
public class GarageStorageService {

    private final S3Client s3Client;

    @Value("${garage.bucket}")
    private String bucket;

    @Value("${app.base-url}")
    private String appBaseUrl;

    private static final Set<String> IMAGE_TYPES = Set.of(
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/gif"
    );

    private static final Set<String> VIDEO_TYPES = Set.of(
            "video/mp4",
            "video/webm",
            "video/quicktime",
            "video/3gpp",
            "video/x-msvideo",
            "video/x-matroska"
    );

    private static final Set<String> AUDIO_TYPES = Set.of(
            "audio/mpeg",
            "audio/mp3",
            "audio/ogg",
            "audio/opus",
            "audio/wav",
            "audio/x-wav",
            "audio/mp4",
            "audio/aac",
            "audio/webm",
            "audio/amr",
            "application/ogg"
    );

    // IMAGE UPLOAD
    public String uploadImage(MultipartFile file, String folder) {
        return uploadMedia(file, folder, IMAGE_TYPES, "Image");
    }

    // VIDEO UPLOAD
    public String uploadVideo(MultipartFile file, String folder) {
        return uploadMedia(file, folder, VIDEO_TYPES, "Video");
    }

    // AUDIO UPLOAD (WhatsApp voice messages supported)
    public String uploadAudio(MultipartFile file, String folder) {
        return uploadMedia(file, folder, AUDIO_TYPES, "Audio");
    }

    // AUTOMATIC IMAGE / VIDEO / AUDIO UPLOAD
    public String uploadMedia(MultipartFile file, String folder) {

        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Media file is required");
        }

        String contentType = resolveContentType(file);

        if (IMAGE_TYPES.contains(contentType)) {
            return uploadMedia(file, folder, IMAGE_TYPES, "Image");
        }

        if (VIDEO_TYPES.contains(contentType)) {
            return uploadMedia(file, folder, VIDEO_TYPES, "Video");
        }

        if (AUDIO_TYPES.contains(contentType)) {
            return uploadMedia(file, folder, AUDIO_TYPES, "Audio");
        }

        throw new IllegalArgumentException(
                "Unsupported media type: " + contentType
        );
    }

    private String uploadMedia(
            MultipartFile file,
            String folder,
            Set<String> allowedTypes,
            String mediaName
    ) {

        try {
            if (file == null || file.isEmpty()) {
                throw new IllegalArgumentException(
                        mediaName + " file is required"
                );
            }

            if (folder == null || !folder.matches("[a-zA-Z0-9_-]+")) {
                throw new IllegalArgumentException("Invalid storage folder");
            }

            String contentType = resolveContentType(file);

            if (!allowedTypes.contains(contentType)) {
                throw new IllegalArgumentException(
                        "Invalid " + mediaName.toLowerCase()
                                + " format: " + contentType
                );
            }

            String extension = resolveExtension(
                    contentType,
                    file.getOriginalFilename()
            );

            String objectKey = folder + "/"
                    + UUID.randomUUID()
                    + extension;

            PutObjectRequest request = PutObjectRequest.builder()
                    .bucket(bucket)
                    .key(objectKey)
                    .contentType(contentType)
                    .contentLength(file.getSize())
                    .build();

            s3Client.putObject(
                    request,
                    RequestBody.fromInputStream(
                            file.getInputStream(),
                            file.getSize()
                    )
            );

            return objectKey;

        } catch (IOException e) {
            throw new RuntimeException(
                    "Failed to upload " + mediaName.toLowerCase()
                            + " to Garage",
                    e
            );
        }
    }

    private String resolveContentType(MultipartFile file) {

        String contentType = file.getContentType();

        if (contentType == null || contentType.isBlank()) {
            throw new IllegalArgumentException(
                    "Media content type is missing"
            );
        }

        return contentType.toLowerCase(Locale.ROOT).trim();
    }

    // PUBLIC URL
    public String getPublicUrl(String objectKey) {

        if (objectKey == null || objectKey.isBlank()) {
            return null;
        }

        String filename = objectKey.substring(
                objectKey.lastIndexOf('/') + 1
        );

        return appBaseUrl.replaceAll("/+$", "")
                + "/public/template-media/" + filename;
    }

    // PUBLIC URL WITH CUSTOM MEDIA FOLDER
    public String getPublicUrl(String objectKey, String publicFolder) {

        if (objectKey == null || objectKey.isBlank()) {
            return null;
        }

        if (publicFolder == null ||
                !publicFolder.matches("[a-zA-Z0-9_-]+")) {
            throw new IllegalArgumentException(
                    "Invalid public media folder"
            );
        }

        String filename = objectKey.substring(
                objectKey.lastIndexOf('/') + 1
        );

        return appBaseUrl.replaceAll("/+$", "")
                + "/public/" + publicFolder + "/" + filename;
    }

    // DOWNLOAD OBJECT
    public byte[] getObjectBytes(String objectKey) {

        return s3Client.getObjectAsBytes(
                GetObjectRequest.builder()
                        .bucket(bucket)
                        .key(objectKey)
                        .build()
        ).asByteArray();
    }

    // DELETE OBJECT
    public void deleteImage(String objectKey) {

        if (objectKey == null || objectKey.isBlank()) {
            return;
        }

        s3Client.deleteObject(
                DeleteObjectRequest.builder()
                        .bucket(bucket)
                        .key(objectKey)
                        .build()
        );
    }

    private static String resolveExtension(
            String contentType,
            String originalName
    ) {

        switch (contentType) {

            case "image/jpeg":
                return ".jpg";

            case "image/png":
                return ".png";

            case "image/webp":
                return ".webp";

            case "image/gif":
                return ".gif";

            case "video/mp4":
                return ".mp4";

            case "video/webm":
                return ".webm";

            case "video/quicktime":
                return ".mov";

            case "video/3gpp":
                return ".3gp";

            case "video/x-msvideo":
                return ".avi";

            case "video/x-matroska":
                return ".mkv";

            case "audio/mpeg":
            case "audio/mp3":
                return ".mp3";

            case "audio/ogg":
            case "application/ogg":
                return ".ogg";

            case "audio/opus":
                return ".opus";

            case "audio/wav":
            case "audio/x-wav":
                return ".wav";

            case "audio/mp4":
                return ".m4a";

            case "audio/aac":
                return ".aac";

            case "audio/webm":
                return ".webm";

            case "audio/amr":
                return ".amr";

            default:
                if (originalName != null &&
                        originalName.contains(".")) {

                    String ext = originalName.substring(
                            originalName.lastIndexOf(".")
                    ).toLowerCase(Locale.ROOT);

                    if (ext.matches("\\.[a-z0-9]{1,5}")) {
                        return ext;
                    }
                }

                return "";
        }
    }
}
