package com.biffis.tracker.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;

import java.util.List;
import java.util.UUID;

/**
 * Edit an existing tracker. {@code properties} are in display order. Fields are
 * only removed when listed in {@code removedPropertyIds}; one that's in neither
 * list (e.g. the other user added it meanwhile) is kept, after the listed ones.
 */
public record UpdateEventTypeRequest(
        @NotBlank String name,
        @NotBlank String icon,
        @Valid List<UpdatePropertyRequest> properties,
        List<UUID> removedPropertyIds) {
}
