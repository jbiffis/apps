package com.biffis.tracker.service;

import com.biffis.tracker.dto.PrescriptionRequest;
import com.biffis.tracker.model.Prescription;
import com.biffis.tracker.service.DoseWindow.Dose;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class DoseWindowTest {

    private static final OffsetDateTime T0 = OffsetDateTime.parse("2026-03-01T06:00:00Z");

    private static Prescription rx(String doseMin, String doseMax, Integer minH, Integer maxH, Integer perDay, String max) {
        Prescription p = new Prescription(UUID.randomUUID());
        p.apply(UUID.randomUUID(), new PrescriptionRequest("x", new BigDecimal(doseMin), new BigDecimal(doseMax),
                "tablet", minH == null ? null : minH * 60, maxH == null ? null : maxH * 60, perDay, false,
                max == null ? null : new BigDecimal(max), LocalDate.now(), null, null, null, null, null));
        return p;
    }

    private static Dose dose(int hour, String amount) {
        return new Dose(T0.plusHours(hour), new BigDecimal(amount));
    }

    private static DoseWindow window(Prescription p, Dose... recent) {
        return DoseWindow.of(p, recent.length == 0 ? null : recent[recent.length - 1], List.of(recent));
    }

    @Test
    void nothingLogged_noWindow() {
        DoseWindow w = window(rx("2", "2", 6, 6, null, "6"));
        assertThat(w.opensAt()).isNull();
        assertThat(w.closesAt()).isNull();
        assertThat(w.takenLast24h()).isEqualByComparingTo("0");
    }

    @Test
    void range_opensAtLowEnd_closesAtHighEnd() {
        DoseWindow w = window(rx("1", "2", 4, 6, null, null), dose(0, "2"));
        assertThat(w.opensAt()).isEqualTo(T0.plusHours(4));
        assertThat(w.closesAt()).isEqualTo(T0.plusHours(6));
    }

    @Test
    void timesPerDay_isSpacedEvenly() {
        DoseWindow w = window(rx("1", "1", null, null, 3, null), dose(0, "1"));
        assertThat(w.opensAt()).isEqualTo(T0.plusHours(8));
        assertThat(w.closesAt()).isEqualTo(T0.plusHours(8));
    }

    @Test
    void rollingMax_holdsBackUntilOldestDoseIs24hOld() {
        DoseWindow w = window(rx("2", "2", 6, 6, null, "6"), dose(0, "2"), dose(6, "2"), dose(12, "2"));
        assertThat(w.takenLast24h()).isEqualByComparingTo("6");
        assertThat(w.opensAt()).isEqualTo(T0.plusHours(24));
        assertThat(w.limitedByMax()).isTrue();
        assertThat(w.closesAt()).isNull();
    }

    @Test
    void rollingMax_waitsForAsManyDosesAsNeeded() {
        // 7 taken, max 6, next needs 2: both the 1 and the first 3 must expire.
        DoseWindow w = window(rx("2", "2", 1, 1, null, "6"), dose(0, "1"), dose(2, "3"), dose(4, "3"));
        assertThat(w.opensAt()).isEqualTo(T0.plusHours(26));
    }

    @Test
    void rollingMax_doesNotMatterWhenIntervalIsLater() {
        DoseWindow w = window(rx("2", "2", 30, 30, null, "2"), dose(0, "2"));
        assertThat(w.opensAt()).isEqualTo(T0.plusHours(30));
        assertThat(w.limitedByMax()).isFalse();
    }

    @Test
    void rollingMax_smallestDoseStillFits() {
        DoseWindow w = window(rx("1", "2", 4, 6, null, "3"), dose(0, "2"));
        assertThat(w.opensAt()).isEqualTo(T0.plusHours(4));
        assertThat(w.limitedByMax()).isFalse();
    }
}
