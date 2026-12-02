package com.eventcampus.backend.repository;

import com.eventcampus.backend.entity.Category;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.util.Optional;

public interface CategoryRepository extends JpaRepository<Category, Integer> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from Category c where c.idCategory = :id")
    Optional<Category> findByIdForUpdate(@Param("id") Integer id);
}
