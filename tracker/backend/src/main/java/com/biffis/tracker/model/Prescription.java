package com.biffis.tracker.model;

import com.biffis.tracker.dto.PrescriptionRequest;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

/** One user's dosing instructions for a medication tracker. Always user-scoped. */
@Entity
@Table(name = "prescriptions")
public class Prescription {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "event_type_id", nullable = false)
    private UUID eventTypeId;

    @Column(name = "dose_min", nullable = false)
    private BigDecimal doseMin;

    @Column(name = "dose_max", nullable = false)
    private BigDecimal doseMax;

    @Column(name = "dose_unit", nullable = false)
    private String doseUnit;

    @Column(name = "interval_min_minutes")
    private Integer intervalMinMinutes;

    @Column(name = "interval_max_minutes")
    private Integer intervalMaxMinutes;

    @Column(name = "times_per_day")
    private Integer timesPerDay;

    @Column(name = "as_needed", nullable = false)
    private boolean asNeeded;

    @Column(name = "max_per_day")
    private BigDecimal maxPerDay;

    @Column(name = "start_date", nullable = false)
    private LocalDate startDate;

    @Column(name = "end_date")
    private LocalDate endDate;

    @Column(name = "instructions")
    private String instructions;

    @Column(name = "prescriber")
    private String prescriber;

    @Column(name = "pharmacy")
    private String pharmacy;

    @Column(name = "issued_on")
    private LocalDate issuedOn;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    protected Prescription() {
    }

    public Prescription(UUID userId) {
        this.userId = userId;
        this.createdAt = OffsetDateTime.now();
    }

    /** Overwrite everything but the owner with an already validated request. */
    public void apply(UUID eventTypeId, PrescriptionRequest r) {
        this.eventTypeId = eventTypeId;
        this.doseMin = r.doseMin();
        this.doseMax = r.doseMax();
        this.doseUnit = r.doseUnit();
        this.intervalMinMinutes = r.intervalMinMinutes();
        this.intervalMaxMinutes = r.intervalMaxMinutes();
        this.timesPerDay = r.timesPerDay();
        this.asNeeded = r.asNeeded();
        this.maxPerDay = r.maxPerDay();
        this.startDate = r.startDate();
        this.endDate = r.endDate();
        this.instructions = blankToNull(r.instructions());
        this.prescriber = blankToNull(r.prescriber());
        this.pharmacy = blankToNull(r.pharmacy());
        this.issuedOn = r.issuedOn();
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    public UUID getId() {
        return id;
    }

    public UUID getUserId() {
        return userId;
    }

    public UUID getEventTypeId() {
        return eventTypeId;
    }

    public BigDecimal getDoseMin() {
        return doseMin;
    }

    public BigDecimal getDoseMax() {
        return doseMax;
    }

    public String getDoseUnit() {
        return doseUnit;
    }

    public Integer getIntervalMinMinutes() {
        return intervalMinMinutes;
    }

    public Integer getIntervalMaxMinutes() {
        return intervalMaxMinutes;
    }

    public Integer getTimesPerDay() {
        return timesPerDay;
    }

    public boolean isAsNeeded() {
        return asNeeded;
    }

    public BigDecimal getMaxPerDay() {
        return maxPerDay;
    }

    public LocalDate getStartDate() {
        return startDate;
    }

    public LocalDate getEndDate() {
        return endDate;
    }

    public String getInstructions() {
        return instructions;
    }

    public String getPrescriber() {
        return prescriber;
    }

    public String getPharmacy() {
        return pharmacy;
    }

    public LocalDate getIssuedOn() {
        return issuedOn;
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }
}
