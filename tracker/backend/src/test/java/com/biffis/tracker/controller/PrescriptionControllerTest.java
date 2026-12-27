package com.biffis.tracker.controller;

import com.biffis.tracker.AbstractIntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Prescriptions: privacy between users, phases, dose windows from the log, dose-field handling. */
@AutoConfigureMockMvc
class PrescriptionControllerTest extends AbstractIntegrationTest {

    private static final String A = "jeremy@biffis.com";
    private static final String B = "carley401@gmail.com";

    @Autowired
    MockMvc mockMvc;
    @Autowired
    ObjectMapper json;

    private String token(String email) throws Exception {
        String body = mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"password\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readTree(body).get("token").asText();
    }

    private JsonNode send(String who, MockHttpServletRequestBuilder req, Object body, int expected) throws Exception {
        req.header("Authorization", "Bearer " + token(who));
        if (body != null) {
            req.contentType(MediaType.APPLICATION_JSON).content(body.toString());
        }
        String out = mockMvc.perform(req).andExpect(status().is(expected)).andReturn().getResponse().getContentAsString();
        return out.isEmpty() ? null : json.readTree(out);
    }

    /** A new medication tracker with no dose field; returns its slug. */
    private String tracker() throws Exception {
        return send(A, post("/api/event-types"),
                "{\"name\":\"Med " + UUID.randomUUID() + "\",\"parentSlug\":\"medication\",\"icon\":\"pill\",\"properties\":[]}",
                201).get("slug").asText();
    }

    private ObjectNode rx(String slug) {
        return json.createObjectNode().put("eventTypeSlug", slug).put("doseMin", 2).put("doseMax", 2)
                .put("doseUnit", "tablet").put("intervalMinMinutes", 240).put("intervalMaxMinutes", 360)
                .put("maxPerDay", 6).put("startDate", LocalDate.now().minusDays(2).toString());
    }

    private JsonNode only(String who, String slug) throws Exception {
        JsonNode found = null;
        for (JsonNode p : send(who, get("/api/prescriptions"), null, 200)) {
            if (p.get("tracker").get("slug").asText().equals(slug)) {
                assertThat(found).as("one prescription for the tracker").isNull();
                found = p;
            }
        }
        return found;
    }

    private void log(String who, String slug, OffsetDateTime at, String propertyId, Double amount) throws Exception {
        ObjectNode body = json.createObjectNode().put("eventTypeSlug", slug).put("occurredAt", at.toString());
        var opts = body.putArray("options");
        if (amount != null) {
            opts.addObject().put("propertyId", propertyId).put("value", amount);
        }
        send(who, post("/api/logged-events"), body, 201);
    }

    private static OffsetDateTime time(JsonNode n) {
        return OffsetDateTime.parse(n.asText());
    }

    @Test
    void requiresLogin() throws Exception {
        mockMvc.perform(get("/api/prescriptions")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/prescriptions/parse")).andExpect(status().isUnauthorized());
    }

    @Test
    void privateToTheirOwner() throws Exception {
        String slug = tracker();
        send(A, post("/api/prescriptions"), rx(slug), 204);
        String id = only(A, slug).get("id").asText();

        assertThat(only(B, slug)).isNull();
        send(B, put("/api/prescriptions/" + id), rx(slug), 404);
        send(B, delete("/api/prescriptions/" + id), null, 404);

        // The other person's doses of the shared tracker don't move my window.
        log(B, slug, OffsetDateTime.now().minusHours(1), null, null);
        assertThat(only(A, slug).get("status").get("lastTakenAt").isNull()).isTrue();

        send(A, delete("/api/prescriptions/" + id), null, 204);
        assertThat(only(A, slug)).isNull();
    }

    @Test
    void windowAndRollingMax_followTheLog() throws Exception {
        String slug = tracker();
        send(A, post("/api/prescriptions"), rx(slug), 204);
        JsonNode st = only(A, slug).get("status");
        assertThat(st.get("opensAt").isNull()).isTrue();
        String dose = st.get("dosePropertyId").asText();

        OffsetDateTime now = OffsetDateTime.now().truncatedTo(ChronoUnit.SECONDS);
        log(A, slug, now.minusHours(30), dose, 9.0); // over 24h ago: not counted
        log(A, slug, now.minusHours(10), dose, 1.5);
        log(A, slug, now.minusHours(1), null, null); // no amount: one normal dose (2)
        st = only(A, slug).get("status");
        assertThat(st.get("takenLast24h").asDouble()).isEqualTo(3.5);
        assertThat(st.get("lastAmount").isNull()).isTrue();
        assertThat(time(st.get("opensAt"))).isEqualTo(now.plusHours(3));
        assertThat(time(st.get("closesAt"))).isEqualTo(now.plusHours(5));
        assertThat(st.get("limitedByMax").asBoolean()).isFalse();

        log(A, slug, now.minusMinutes(5), dose, 2.0);
        st = only(A, slug).get("status");
        assertThat(st.get("limitedByMax").asBoolean()).isTrue();
        assertThat(time(st.get("opensAt"))).isEqualTo(now.plusHours(14));
    }

    @Test
    void phases_newestInDateWins() throws Exception {
        String slug = tracker();
        LocalDate d = LocalDate.now();
        send(A, post("/api/prescriptions"), rx(slug).put("prescriber", "ended")
                .put("startDate", d.minusDays(20).toString()).put("endDate", d.minusDays(10).toString()), 204);
        send(A, post("/api/prescriptions"), rx(slug).put("prescriber", "superseded").put("startDate", d.minusDays(9).toString()), 204);
        send(A, post("/api/prescriptions"), rx(slug).put("prescriber", "current").put("startDate", d.minusDays(5).toString()), 204);
        send(A, post("/api/prescriptions"), rx(slug).put("prescriber", "upcoming").put("startDate", d.plusDays(5).toString()), 204);
        int seen = 0;
        for (JsonNode p : send(A, get("/api/prescriptions"), null, 200)) {
            if (p.get("tracker").get("slug").asText().equals(slug)) {
                seen++;
                assertThat(p.get("phase").asText()).isEqualTo(p.get("prescriber").asText());
                assertThat(p.get("status").isNull()).isEqualTo(!p.get("phase").asText().equals("current"));
            }
        }
        assertThat(seen).isEqualTo(4);
    }

    @Test
    void doseField_addedOnlyWhenMissing_andOptional() throws Exception {
        String slug = tracker();
        send(A, post("/api/prescriptions"), rx(slug), 204);
        send(A, put("/api/prescriptions/" + only(A, slug).get("id").asText()), rx(slug).put("doseMax", 3), 204);
        JsonNode props = findType(slug).get("properties");
        assertThat(props).hasSize(1);
        assertThat(props.get(0).get("name").asText()).isEqualTo("Dose");
        assertThat(props.get(0).get("required").asBoolean()).isFalse();

        // A different unit can't share the field: amounts would be mixed up.
        send(A, put("/api/prescriptions/" + only(A, slug).get("id").asText()), rx(slug).put("doseUnit", "mg"), 204);
        assertThat(findType(slug).get("properties")).hasSize(2);

        int before = findType("tylenol").get("properties").size();
        send(B, post("/api/prescriptions"), rx("tylenol"), 204);
        assertThat(findType("tylenol").get("properties")).hasSize(before);
        send(B, delete("/api/prescriptions/" + only(B, "tylenol").get("id").asText()), null, 204);
    }

    private JsonNode findType(String slug) throws Exception {
        return find(send(A, get("/api/event-types"), null, 200), slug);
    }

    private static JsonNode find(JsonNode nodes, String slug) {
        for (JsonNode n : nodes) {
            if (n.get("slug").asText().equals(slug)) {
                return n;
            }
            JsonNode hit = n.hasNonNull("children") ? find(n.get("children"), slug) : null;
            if (hit != null) {
                return hit;
            }
        }
        return null;
    }

    @Test
    void rejectsBadInput() throws Exception {
        String slug = tracker();
        send(A, post("/api/prescriptions"), rx(slug).put("timesPerDay", 3), 422);
        send(A, post("/api/prescriptions"), rx(slug).putNull("intervalMaxMinutes"), 422);
        send(A, post("/api/prescriptions"), rx(slug).put("intervalMaxMinutes", 60), 422);
        send(A, post("/api/prescriptions"), rx(slug).put("doseMax", 1), 422);
        send(A, post("/api/prescriptions"), rx(slug).put("maxPerDay", 1), 422);
        send(A, post("/api/prescriptions"), rx(slug).put("endDate", "2001-01-01"), 422);
        send(A, post("/api/prescriptions"), rx(slug).put("doseUnit", "spoon"), 422);
        send(A, post("/api/prescriptions"), rx("medication"), 403);
        send(A, post("/api/prescriptions"), rx("nope-" + slug), 404);
        assertThat(only(A, slug)).isNull();
    }

    @Test
    void parse_withoutKey_isOffNotBroken() throws Exception {
        assertThat(send(A, get("/api/prescriptions/parse"), null, 200).get("available").asBoolean()).isFalse();
        send(A, post("/api/prescriptions/parse"), "{\"text\":\"2 tablets\"}", 503);
        send(A, post("/api/prescriptions/parse"), "{\"text\":\"\"}", 422);
    }
}
