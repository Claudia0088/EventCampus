
package com.eventcampus.backend.service;

import com.eventcampus.backend.entity.User;
import com.eventcampus.backend.repository.UserRepository;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public AuthService(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    // Connexion d'un utilisateur
    @Transactional
    public User login(String email, String password) {

        if (email == null || email.isBlank()
                || password == null || password.isBlank()) {
            return null;
        }

        User user = userRepository
                .findByEmail(email.trim().toLowerCase(java.util.Locale.ROOT))
                .orElse(null);

        if (user == null || user.getPassword() == null || !"ACTIVE".equals(user.getStatus())) {
            return null;
        }

        if (!passwordEncoder.matches(password, user.getPassword())) {
            return null;
        }

        return user;
    }

    // Rechercher un utilisateur par son adresse e-mail
    @Transactional(readOnly = true)
    public User findByEmail(String email) {

        if (email == null || email.isBlank()) {
            return null;
        }

        return userRepository
                .findByEmail(email.trim().toLowerCase(java.util.Locale.ROOT))
                .orElse(null);
    }
}
