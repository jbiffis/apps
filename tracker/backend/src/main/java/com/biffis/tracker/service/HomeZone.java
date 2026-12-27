package com.biffis.tracker.service;

import java.time.OffsetDateTime;
import java.time.ZoneId;

/**
 * The zone that decides when "today" starts: Eastern, whatever the server's
 * clock is set to. A named zone, not a fixed offset, so daylight saving is handled.
 */
final class HomeZone {

    static final ZoneId ID = ZoneId.of("America/Toronto");

    private HomeZone() {
    }

    /** Eastern midnight at the start of the day that {@code moment} falls in. */
    static OffsetDateTime startOfDay(OffsetDateTime moment) {
        return moment.atZoneSameInstant(ID).toLocalDate().atStartOfDay(ID).toOffsetDateTime();
    }
}
