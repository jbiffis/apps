package com.biffis.tracker.service;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.time.OffsetDateTime;

import static org.assertj.core.api.Assertions.assertThat;

class HomeZoneTest {

    @ParameterizedTest
    @CsvSource({
            // winter evening: already the next day in UTC, still today here
            "2026-12-28T01:30:00Z, 2026-12-27T05:00:00Z",
            "2026-12-28T04:59:59Z, 2026-12-27T05:00:00Z",
            "2026-12-28T05:00:00Z, 2026-12-28T05:00:00Z",
            // summer
            "2026-07-02T03:59:00Z, 2026-07-01T04:00:00Z",
            // clocks go forward Mar 8, back Nov 1: midnight uses that morning's offset
            "2026-03-08T20:00:00Z, 2026-03-08T05:00:00Z",
            "2026-11-01T20:00:00Z, 2026-11-01T04:00:00Z",
    })
    void startsAtEasternMidnight(OffsetDateTime moment, OffsetDateTime expected) {
        assertThat(HomeZone.startOfDay(moment).toInstant()).isEqualTo(expected.toInstant());
    }
}
