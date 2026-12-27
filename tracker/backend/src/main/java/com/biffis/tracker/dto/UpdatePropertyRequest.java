package com.biffis.tracker.dto;

import jakarta.validation.constraints.NotBlank;

import java.util.UUID;

/**
 * One field in an {@link UpdateEventTypeRequest}. With an {@code id} it updates
 * that existing field ({@code presetSlug} is ignored — a field's widget can't
 * change, or its logged values would stop matching it). Without an {@code id}
 * it adds a new field and {@code presetSlug} is required.
 */
public record UpdatePropertyRequest(
        UUID id,
        @NotBlank String name,
        String presetSlug,
        boolean required) {
}
