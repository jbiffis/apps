package com.biffis.tracker.dto;

import java.math.BigDecimal;
import java.util.List;

/**
 * Suggested form values read from dosing text. Never saved as-is: the user
 * checks them against the label first. Null = not stated. {@code notes} lists
 * anything in the text the fields can't express (e.g. a tapering dose).
 */
public record DosingDraft(
        BigDecimal doseMin,
        BigDecimal doseMax,
        String doseUnit,
        Integer intervalMinMinutes,
        Integer intervalMaxMinutes,
        Integer timesPerDay,
        Boolean asNeeded,
        BigDecimal maxPerDay,
        Integer durationDays,
        String instructions,
        List<String> notes) {
}
