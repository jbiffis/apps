package com.biffis.tracker.service;

import com.biffis.tracker.dto.PrescriptionRequest;
import com.biffis.tracker.dto.PrescriptionView;
import com.biffis.tracker.exception.ForbiddenException;
import com.biffis.tracker.exception.NotFoundException;
import com.biffis.tracker.model.EventProperty;
import com.biffis.tracker.model.EventType;
import com.biffis.tracker.model.LoggedEvent;
import com.biffis.tracker.model.LoggedEventOption;
import com.biffis.tracker.model.Prescription;
import com.biffis.tracker.model.PropertyPreset;
import com.biffis.tracker.repository.EventPropertyRepository;
import com.biffis.tracker.repository.EventTypeRepository;
import com.biffis.tracker.repository.LoggedEventOptionRepository;
import com.biffis.tracker.repository.LoggedEventRepository;
import com.biffis.tracker.repository.PrescriptionRepository;
import com.biffis.tracker.repository.PropertyPresetRepository;
import com.biffis.tracker.security.CurrentUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Prescriptions are private: every read and write is scoped to
 * {@code CurrentUser.id()}, and another user's id reads as "not found".
 */
@Service
public class PrescriptionService {

    private final PrescriptionRepository prescriptions;
    private final EventTypeRepository eventTypes;
    private final EventPropertyRepository properties;
    private final PropertyPresetRepository presets;
    private final LoggedEventRepository events;
    private final LoggedEventOptionRepository options;

    public PrescriptionService(PrescriptionRepository prescriptions, EventTypeRepository eventTypes,
                               EventPropertyRepository properties, PropertyPresetRepository presets,
                               LoggedEventRepository events, LoggedEventOptionRepository options) {
        this.prescriptions = prescriptions;
        this.eventTypes = eventTypes;
        this.properties = properties;
        this.presets = presets;
        this.events = events;
        this.options = options;
    }

    /** All the caller's prescriptions, newest first. {@code tz} decides which are in date today. */
    @Transactional(readOnly = true)
    public List<PrescriptionView> list(String tz) {
        LocalDate today = LocalDate.now(StatsService.parseZone(tz));
        List<Prescription> all = prescriptions.findByUserIdOrderByStartDateDescCreatedAtDesc(CurrentUser.id());
        Map<UUID, EventType> typeById = eventTypes
                .findAllById(all.stream().map(Prescription::getEventTypeId).distinct().toList()).stream()
                .collect(Collectors.toMap(EventType::getId, Function.identity()));

        Set<UUID> covered = new HashSet<>(); // trackers whose current prescription was already seen
        List<PrescriptionView> out = new ArrayList<>();
        for (Prescription p : all) {
            String phase;
            if (p.getStartDate().isAfter(today)) {
                phase = "upcoming";
            } else if (p.getEndDate() != null && p.getEndDate().isBefore(today)) {
                phase = "ended";
            } else {
                phase = covered.add(p.getEventTypeId()) ? "current" : "superseded";
            }
            out.add(view(p, typeById.get(p.getEventTypeId()), phase,
                    phase.equals("current") ? status(p) : null));
        }
        return out;
    }

    @Transactional
    public void create(PrescriptionRequest req) {
        save(new Prescription(CurrentUser.id()), req);
    }

    @Transactional
    public void update(UUID id, PrescriptionRequest req) {
        save(owned(id), req);
    }

    /** Removes the prescription only; logged doses are untouched. */
    @Transactional
    public void delete(UUID id) {
        prescriptions.delete(owned(id));
    }

    private Prescription owned(UUID id) {
        return prescriptions.findByIdAndUserId(id, CurrentUser.id())
                .orElseThrow(() -> new NotFoundException("prescription not found"));
    }

    private void save(Prescription p, PrescriptionRequest req) {
        EventType type = eventTypes.findBySlug(req.eventTypeSlug())
                .orElseThrow(() -> new NotFoundException("event type not found"));
        if (!CatalogService.isEditable(type)) {
            throw new ForbiddenException("this event type can't have a prescription");
        }
        p.apply(type.getId(), req);
        prescriptions.save(p);
        if (doseProperty(type.getId(), req.doseUnit()) == null) {
            addDoseProperty(type.getId(), req.doseUnit());
        }
    }

    // ---------- dose amounts ----------

    /** Presets whose logged values are amounts in this unit, preferred first. */
    private static List<String> dosePresets(String unit) {
        return switch (unit) {
            case "mg" -> List.of("dose-mg");
            case "tablet", "capsule" -> List.of("dose-tablets", "dose-amount");
            default -> List.of("dose-amount");
        };
    }

    private Set<UUID> dosePresetIds(String unit) {
        return dosePresets(unit).stream()
                .flatMap(slug -> presets.findBySlug(slug).stream())
                .map(PropertyPreset::getId)
                .collect(Collectors.toSet());
    }

    /** The tracker's active field for amounts in this unit, or null. */
    private EventProperty doseProperty(UUID eventTypeId, String unit) {
        Set<UUID> ids = dosePresetIds(unit);
        return properties.findByEventTypeIdAndArchivedAtIsNullOrderBySortOrderAsc(eventTypeId).stream()
                .filter(p -> ids.contains(p.getPresetId()))
                .findFirst().orElse(null);
    }

    private void addDoseProperty(UUID eventTypeId, String unit) {
        List<EventProperty> current = properties.findByEventTypeIdAndArchivedAtIsNullOrderBySortOrderAsc(eventTypeId);
        Set<String> names = current.stream().map(EventProperty::getName).collect(Collectors.toSet());
        String name = "Dose";
        for (int n = 2; names.contains(name); n++) {
            name = n == 2 ? "Dose (" + unit + ")" : "Dose (" + unit + ") " + n;
        }
        String slug = unit.equals("mg") ? "dose-mg" : "dose-amount";
        PropertyPreset preset = presets.findBySlug(slug)
                .orElseThrow(() -> new NotFoundException("preset not found"));
        int order = current.stream().mapToInt(EventProperty::getSortOrder).max().orElse(-1) + 1;
        properties.save(new EventProperty(eventTypeId, name, null, preset.getId(), false, order));
    }

    // ---------- status ----------

    private PrescriptionView.Status status(Prescription p) {
        OffsetDateTime now = OffsetDateTime.now();
        // Every dose of the tracker counts, whichever prescription it was taken under.
        List<LoggedEvent> recent = events
                .findByUserIdAndEventTypeIdAndDeletedAtIsNullAndOccurredAtGreaterThanAndOccurredAtLessThanEqualOrderByOccurredAtAsc(
                        p.getUserId(), p.getEventTypeId(), now.minusDays(1), now);
        LoggedEvent last = !recent.isEmpty() ? recent.get(recent.size() - 1)
                : events.findFirstByUserIdAndEventTypeIdAndDeletedAtIsNullAndOccurredAtLessThanEqualOrderByOccurredAtDesc(
                        p.getUserId(), p.getEventTypeId(), now).orElse(null);

        List<LoggedEvent> needed = new ArrayList<>(recent);
        if (last != null && recent.isEmpty()) {
            needed.add(last);
        }
        Map<UUID, BigDecimal> amounts = loggedAmounts(needed, p.getDoseUnit());
        // An entry with no amount counts as one dose; the top of a range, so the
        // daily max errs on the safe side.
        Function<LoggedEvent, DoseWindow.Dose> toDose = e ->
                new DoseWindow.Dose(e.getOccurredAt(), amounts.getOrDefault(e.getId(), p.getDoseMax()));

        DoseWindow w = DoseWindow.of(p, last == null ? null : toDose.apply(last),
                recent.stream().map(toDose).toList());
        EventProperty field = doseProperty(p.getEventTypeId(), p.getDoseUnit());
        return new PrescriptionView.Status(
                last == null ? null : last.getOccurredAt(),
                last == null ? null : amounts.get(last.getId()),
                w.takenLast24h(), w.opensAt(), w.closesAt(), w.limitedByMax(),
                field == null ? null : field.getId());
    }

    /** Amounts recorded on these entries, by entry id. Includes fields since removed from the tracker. */
    private Map<UUID, BigDecimal> loggedAmounts(List<LoggedEvent> entries, String unit) {
        if (entries.isEmpty()) {
            return Map.of();
        }
        List<LoggedEventOption> all = options.findByLoggedEventIdIn(entries.stream().map(LoggedEvent::getId).toList());
        Set<UUID> presetIds = dosePresetIds(unit);
        Set<UUID> doseFields = properties
                .findAllById(all.stream().map(LoggedEventOption::getEventPropertyId).distinct().toList()).stream()
                .filter(p -> presetIds.contains(p.getPresetId()))
                .map(EventProperty::getId)
                .collect(Collectors.toSet());
        Map<UUID, BigDecimal> out = new HashMap<>();
        for (LoggedEventOption o : all) {
            if (doseFields.contains(o.getEventPropertyId()) && o.getValue().isNumber()) {
                out.merge(o.getLoggedEventId(), o.getValue().decimalValue(), BigDecimal::add);
            }
        }
        return out;
    }

    private static PrescriptionView view(Prescription p, EventType t, String phase, PrescriptionView.Status status) {
        return new PrescriptionView(p.getId(),
                new PrescriptionView.TrackerRef(t.getSlug(), t.getName(), t.getIcon()),
                p.getDoseMin(), p.getDoseMax(), p.getDoseUnit(),
                p.getIntervalMinMinutes(), p.getIntervalMaxMinutes(), p.getTimesPerDay(),
                p.isAsNeeded(), p.getMaxPerDay(), p.getStartDate(), p.getEndDate(),
                p.getInstructions(), p.getPrescriber(), p.getPharmacy(), p.getIssuedOn(), phase, status);
    }
}
