package com.eventcampus.backend.controller;

import com.eventcampus.backend.service.QrCheckInService;
import com.eventcampus.backend.service.QrImageDecoder;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import java.security.Principal;

@RestController
@RequestMapping("/api/check-in")
public class QrCheckInController {
    private final QrCheckInService service;
    public QrCheckInController(QrCheckInService service) { this.service = service; }
    public record ScanRequest(@NotNull @Positive Integer eventId, @NotBlank @Size(max = 47) String token) {}

    @GetMapping("/events")
    public ResponseEntity<?> today(Principal principal) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.today(principal.getName()));
    }
    // Custom header + JSON prevent cross-origin simple form submissions. CORS stays restricted.
    private void requireIntent(String header) {
        if (!"1".equals(header)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Requête de scan invalide.");
    }
    @PostMapping(value = "/scan", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> scan(Principal principal, @RequestHeader(value = "X-EventCampus-Scan", defaultValue = "") String intent,
            @Valid @RequestBody ScanRequest request) {
        requireIntent(intent);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.scan(principal.getName(), request.eventId(), request.token()));
    }
    @PostMapping(value = "/scan-image", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> image(Principal principal, @RequestHeader(value = "X-EventCampus-Scan", defaultValue = "") String intent,
            @RequestParam Integer eventId, @RequestParam MultipartFile image) throws java.io.IOException {
        requireIntent(intent);
        if (image.getSize() > 5 * 1024 * 1024) throw new ResponseStatusException(HttpStatus.CONTENT_TOO_LARGE, "Image trop volumineuse (5 Mo maximum).");
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.scan(principal.getName(), eventId, QrImageDecoder.decode(image.getBytes())));
    }
}
