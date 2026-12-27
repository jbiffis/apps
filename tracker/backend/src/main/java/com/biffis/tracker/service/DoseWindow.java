package com.biffis.tracker.service;

import com.biffis.tracker.model.Prescription;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * When the next dose window opens and closes, from a prescription and the doses
 * logged so far. Pure calculation. It only restates the instructions entered by
 * the user; it knows nothing about other medications.
 */
record DoseWindow(OffsetDateTime opensAt, OffsetDateTime closesAt, boolean limitedByMax, BigDecimal takenLast24h) {

    record Dose(OffsetDateTime at, BigDecimal amount) {
    }

    /**
     * @param last   most recent dose ever, or null
     * @param recent doses in the 24 hours before {@code now}, oldest first
     */
    static DoseWindow of(Prescription p, Dose last, List<Dose> recent) {
        BigDecimal taken = recent.stream().map(Dose::amount).reduce(BigDecimal.ZERO, BigDecimal::add);

        OffsetDateTime opens = null;
        OffsetDateTime closes = null;
        if (last != null) {
            if (p.getTimesPerDay() != null) {
                // "3 times a day" gives no exact gap; assume evenly spaced.
                opens = last.at().plus(Duration.ofDays(1).dividedBy(p.getTimesPerDay()));
                closes = opens;
            } else {
                opens = last.at().plusMinutes(p.getIntervalMinMinutes());
                closes = last.at().plusMinutes(p.getIntervalMaxMinutes());
            }
        }

        // Rolling max: wait until enough old doses are over 24 hours old for
        // another (smallest allowed) dose to fit under it.
        boolean limited = false;
        if (p.getMaxPerDay() != null) {
            BigDecimal wouldBe = taken.add(p.getDoseMin());
            OffsetDateTime fits = null;
            for (Dose d : recent) {
                if (wouldBe.compareTo(p.getMaxPerDay()) <= 0) {
                    break;
                }
                wouldBe = wouldBe.subtract(d.amount());
                fits = d.at().plusDays(1);
            }
            if (fits != null && (opens == null || fits.isAfter(opens))) {
                opens = fits;
                limited = true;
                if (closes != null && !closes.isAfter(opens)) {
                    closes = null;
                }
            }
        }
        return new DoseWindow(opens, closes, limited, taken);
    }
}
