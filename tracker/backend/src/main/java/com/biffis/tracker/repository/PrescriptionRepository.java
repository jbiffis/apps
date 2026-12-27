package com.biffis.tracker.repository;

import com.biffis.tracker.model.Prescription;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** User-scoped only, like LoggedEventRepository: never use findAll/findById here. */
public interface PrescriptionRepository extends JpaRepository<Prescription, UUID> {

    /** Newest first: the first in-date one per tracker is the current one. */
    List<Prescription> findByUserIdOrderByStartDateDescCreatedAtDesc(UUID userId);

    Optional<Prescription> findByIdAndUserId(UUID id, UUID userId);
}
