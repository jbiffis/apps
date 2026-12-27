package com.biffis.tracker.dto;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Create or fully replace a prescription. Timing is either an interval range
 * ("every 4-6 hours"; equal ends for a plain "every 6 hours") or timesPerDay.
 */
public record PrescriptionRequest(
        @NotBlank String eventTypeSlug,
        @NotNull @Positive @DecimalMax("10000") BigDecimal doseMin,
        @NotNull @Positive @DecimalMax("10000") BigDecimal doseMax,
        @NotNull @Pattern(regexp = UNITS) String doseUnit,
        @Min(1) @Max(MAX_INTERVAL) Integer intervalMinMinutes,
        @Min(1) @Max(MAX_INTERVAL) Integer intervalMaxMinutes,
        @Min(1) @Max(24) Integer timesPerDay,
        boolean asNeeded,
        @Positive @DecimalMax("100000") BigDecimal maxPerDay,
        @NotNull LocalDate startDate,
        LocalDate endDate,
        @Size(max = 500) String instructions,
        @Size(max = 120) String prescriber,
        @Size(max = 120) String pharmacy,
        LocalDate issuedOn) {

    public static final String UNITS = "tablet|capsule|mg|mL|puff|drop|injection|patch";
    private static final int MAX_INTERVAL = 60 * 24 * 31;

    @JsonIgnore
    @AssertTrue(message = "the larger dose can't be below the smaller one")
    public boolean isDoseRangeValid() {
        return doseMin == null || doseMax == null || doseMax.compareTo(doseMin) >= 0;
    }

    @JsonIgnore
    @AssertTrue(message = "needs either an interval or a number of times per day")
    public boolean isTimingValid() {
        if (intervalMinMinutes == null || intervalMaxMinutes == null) {
            return intervalMinMinutes == null && intervalMaxMinutes == null && timesPerDay != null;
        }
        return timesPerDay == null && intervalMaxMinutes >= intervalMinMinutes;
    }

    @JsonIgnore
    @AssertTrue(message = "the daily maximum is smaller than one dose")
    public boolean isMaxPerDayValid() {
        return maxPerDay == null || doseMin == null || maxPerDay.compareTo(doseMin) >= 0;
    }

    @JsonIgnore
    @AssertTrue(message = "the end date is before the start date")
    public boolean isDateRangeValid() {
        return startDate == null || endDate == null || !endDate.isBefore(startDate);
    }
}
