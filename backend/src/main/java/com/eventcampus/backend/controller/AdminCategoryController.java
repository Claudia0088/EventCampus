package com.eventcampus.backend.controller;

import com.eventcampus.backend.service.AdminCategoryService;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.*;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/categories")
public class AdminCategoryController {
    private final AdminCategoryService categories;
    public AdminCategoryController(AdminCategoryService categories) { this.categories = categories; }
    @PostMapping public ResponseEntity<?> create(@RequestBody AdminCategoryService.Input input) {
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("message", "Catégorie créée.", "category", categories.create(input)));
    }
    @PatchMapping("/{id}") public Map<String,Object> update(@PathVariable Integer id, @RequestBody AdminCategoryService.Input input) {
        return Map.of("message", "Catégorie modifiée.", "category", categories.update(id, input));
    }
    @GetMapping("/{id}/deletion-check") public AdminCategoryService.DeletionCheck check(@PathVariable Integer id) { return categories.deletionCheck(id); }
    @DeleteMapping("/{id}") public Map<String,String> delete(@PathVariable Integer id) {
        categories.delete(id); return Map.of("message", "Catégorie supprimée.");
    }
}
