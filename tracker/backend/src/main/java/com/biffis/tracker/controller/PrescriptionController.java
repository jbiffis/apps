package com.biffis.tracker.controller;

import com.biffis.tracker.dto.DosingDraft;
import com.biffis.tracker.dto.ParseDosingRequest;
import com.biffis.tracker.dto.PrescriptionRequest;
import com.biffis.tracker.dto.PrescriptionView;
import com.biffis.tracker.service.DosingTextParser;
import com.biffis.tracker.service.PrescriptionService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** The caller's own prescriptions and their next-dose windows. */
@RestController
@RequestMapping("/api/prescriptions")
public class PrescriptionController {

    private final PrescriptionService prescriptions;
    private final DosingTextParser parser;

    public PrescriptionController(PrescriptionService prescriptions, DosingTextParser parser) {
        this.prescriptions = prescriptions;
        this.parser = parser;
    }

    @GetMapping
    public List<PrescriptionView> list(@RequestParam(required = false) String tz) {
        return prescriptions.list(tz);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void create(@Valid @RequestBody PrescriptionRequest request) {
        prescriptions.create(request);
    }

    @PutMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void update(@PathVariable UUID id, @Valid @RequestBody PrescriptionRequest request) {
        prescriptions.update(id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id) {
        prescriptions.delete(id);
    }

    /** Whether the text helper is configured, so the UI can hide it. */
    @GetMapping("/parse")
    public Map<String, Boolean> parseAvailable() {
        return Map.of("available", parser.isAvailable());
    }

    /** Suggest form values from pasted dosing text. Saves nothing. */
    @PostMapping("/parse")
    public DosingDraft parse(@Valid @RequestBody ParseDosingRequest request) {
        return parser.parse(request.text());
    }
}
