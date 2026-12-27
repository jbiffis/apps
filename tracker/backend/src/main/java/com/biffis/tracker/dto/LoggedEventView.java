package com.biffis.tracker.dto;

import com.fasterxml.jackson.databind.JsonNode;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record LoggedEventView(
        UUID id,
        EventTypeRef eventType,
        OffsetDateTime occurredAt,
        String note,
        List<OptionView> options,
        OffsetDateTime createdAt) {

    public record EventTypeRef(String slug, String name) {
    }

    /**
     * {@code propertyId} identifies the field unambiguously (a removed field's
     * name can be reused); {@code presetSlug} lets the client format units even
     * when the field has since been removed from the catalog.
     */
    public record OptionView(UUID propertyId, String property, String presetSlug, JsonNode value) {
    }
}
