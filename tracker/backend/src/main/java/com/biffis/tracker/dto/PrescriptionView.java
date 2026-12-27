package com.biffis.tracker.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * {@code phase}: current | superseded (a newer one for the same tracker is
 * current) | upcoming | ended. {@code status} is present only when current.
 */
public record PrescriptionView(
        UUID id,
        TrackerRef tracker,
        BigDecimal doseMin,
        BigDecimal doseMax,
        String doseUnit,
        Integer intervalMinMinutes,
        Integer intervalMaxMinutes,
        Integer timesPerDay,
        boolean asNeeded,
        BigDecimal maxPerDay,
        LocalDate startDate,
        LocalDate endDate,
        String instructions,
        String prescriber,
        String pharmacy,
        LocalDate issuedOn,
        String phase,
        Status status) {

    public record TrackerRef(String slug, String name, String icon) {
    }

    /**
     * Facts derived from the log; the client compares them with its own clock.
     * {@code opensAt}/{@code closesAt} bound the next dose window. Both are null
     * when nothing limits a dose (none logged yet, no max reached);
     * {@code closesAt} alone is null when the daily max delays the opening past
     * it. {@code dosePropertyId} is the tracker field that holds the amount.
     */
    public record Status(
            OffsetDateTime lastTakenAt,
            BigDecimal lastAmount,
            BigDecimal takenLast24h,
            OffsetDateTime opensAt,
            OffsetDateTime closesAt,
            boolean limitedByMax,
            UUID dosePropertyId) {
    }
}
