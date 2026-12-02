package com.eventcampus.backend.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

@RestControllerAdvice
public class ApiExceptionHandler {
    private static final Logger logger = LoggerFactory.getLogger(ApiExceptionHandler.class);

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, String>> responseStatus(ResponseStatusException error) {
        return response(error.getStatusCode(), message(error, "Requête impossible."));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<Map<String, String>> conflict(DataIntegrityViolationException error) {
        return response(HttpStatus.CONFLICT, "La modification entre en conflit avec des données existantes.");
    }

    @ExceptionHandler(DataAccessException.class)
    public ResponseEntity<Map<String, String>> dataAccess(DataAccessException error) {
        logger.error("Erreur d'accès aux données.", error);
        return response(HttpStatus.SERVICE_UNAVAILABLE, "Enregistrement indisponible. Réessayez.");
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<Map<String, String>> uploadTooLarge(MaxUploadSizeExceededException error) {
        return response(HttpStatus.CONTENT_TOO_LARGE, "Fichier trop volumineux. La limite est de 5 Mo.");
    }

    @ExceptionHandler({
            MethodArgumentNotValidException.class,
            HttpMessageNotReadableException.class,
            MethodArgumentTypeMismatchException.class,
            MissingServletRequestPartException.class,
            MissingServletRequestParameterException.class
    })
    public ResponseEntity<Map<String, String>> invalidRequest(Exception error) {
        return response(HttpStatus.BAD_REQUEST, "Données de requête invalides. Vérifiez les champs et réessayez.");
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<Map<String, String>> unexpected(Exception error) {
        logger.error("Erreur inattendue pendant le traitement de la requête.", error);
        return response(HttpStatus.INTERNAL_SERVER_ERROR, "Une erreur interne est survenue. Réessayez.");
    }

    private ResponseEntity<Map<String, String>> response(
            org.springframework.http.HttpStatusCode status, String message) {
        return ResponseEntity.status(status)
                .cacheControl(CacheControl.noStore())
                .body(Map.of("message", message));
    }

    private String message(ResponseStatusException error, String fallback) {
        return error.getReason() == null ? fallback : error.getReason();
    }
}
