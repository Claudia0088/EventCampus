package com.eventcampus.backend.controller;

import com.eventcampus.backend.dto.ModeratorEventResponse;
import com.eventcampus.backend.service.EventModerationService;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/moderator/events")
public class ModeratorEventController {
    private final EventModerationService moderation;
    public ModeratorEventController(EventModerationService moderation) { this.moderation = moderation; }

    @GetMapping("/stats")
    public EventModerationService.Stats stats() { return moderation.stats(); }

    @GetMapping("/pending")
    public List<ModeratorEventResponse> pending() { return moderation.pending(); }

    @PatchMapping("/{id}/approve")
    public EventModerationService.Decision approve(@PathVariable Integer id) { return moderation.approve(id); }

    @PatchMapping("/{id}/reject")
    public EventModerationService.Decision reject(@PathVariable Integer id) { return moderation.reject(id); }
}
