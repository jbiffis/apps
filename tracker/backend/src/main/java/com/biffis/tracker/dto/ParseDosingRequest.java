package com.biffis.tracker.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Dosing instructions only. This text is sent to Anthropic — see docs/PRIVACY.md. */
public record ParseDosingRequest(@NotBlank @Size(max = 500) String text) {
}
