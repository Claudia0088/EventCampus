package com.eventcampus.backend.repository;
import com.eventcampus.backend.entity.Registration;
import org.springframework.data.jpa.repository.*;
import java.util.*;

public interface RegistrationRepository extends JpaRepository<Registration, Integer> {
    long countByEvent_IdEventAndStatusIn(Integer idEvent, Collection<String> statuses);
    Optional<Registration> findByUser_IdUserAndEvent_IdEvent(Integer idUser, Integer idEvent);
    // Older events can reference a creator or category that has since been deleted.
    @Query("""
            select registration as registration, creator.idUser as creatorId,
                   category.idCategory as categoryId, category.name as categoryName
            from Registration registration
            join fetch registration.event event
            left join event.category category
            left join event.creator creator
            where registration.user.idUser = :idUser
            order by registration.registeredAt desc
            """)
    List<TicketRow> findByUser_IdUserOrderByRegisteredAtDesc(Integer idUser);

    interface TicketRow {
        Registration getRegistration();
        Integer getCreatorId();
        Integer getCategoryId();
        String getCategoryName();
    }
}
