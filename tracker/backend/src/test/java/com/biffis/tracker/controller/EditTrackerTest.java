package com.biffis.tracker.controller;

import com.biffis.tracker.AbstractIntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** PUT /event-types/{id}: editing a tracker, and what that does to logged entries. */
@AutoConfigureMockMvc
class EditTrackerTest extends AbstractIntegrationTest {

    private static final String CARLEY = "carley401@gmail.com";
    private static final String JEREMY = "jeremy@biffis.com";

    @Autowired
    MockMvc mockMvc;

    @Autowired
    ObjectMapper objectMapper;

    private String token(String email) throws Exception {
        return call(null, HttpMethod.POST, "/api/auth/login",
                "{\"email\":\"" + email + "\",\"password\":\"password\"}", 200).get("token").asText();
    }

    private JsonNode call(String token, HttpMethod method, String path, String body, int expected) throws Exception {
        var req = request(method, path);
        if (token != null) {
            req = req.header("Authorization", "Bearer " + token);
        }
        if (body != null) {
            req = req.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        String out = mockMvc.perform(req).andExpect(status().is(expected))
                .andReturn().getResponse().getContentAsString();
        return out.isEmpty() ? null : objectMapper.readTree(out);
    }

    /** A tracker with text fields A and B. Unique name, as the test DB may be reused. */
    private JsonNode tracker(String token) throws Exception {
        return call(token, HttpMethod.POST, "/api/event-types", """
                {"name":"Edit %s","icon":"Pill","properties":[
                  {"name":"A","presetSlug":"text-short","required":false,"sortOrder":0},
                  {"name":"B","presetSlug":"text-short","required":false,"sortOrder":1}]}
                """.formatted(UUID.randomUUID()), 201);
    }

    private JsonNode edit(String token, JsonNode t, String name, String fields, String removed, int expected)
            throws Exception {
        return call(token, HttpMethod.PUT, "/api/event-types/" + t.get("id").asText(),
                "{\"name\":\"" + name + "\",\"icon\":\"Heart\",\"properties\":[" + fields
                        + "],\"removedPropertyIds\":[" + removed + "]}", expected);
    }

    private static String prop(JsonNode t, int i) {
        return t.get("properties").get(i).get("id").asText();
    }

    private static String field(String id, String name) {
        return "{\"id\":\"" + id + "\",\"name\":\"" + name + "\",\"required\":false}";
    }

    private static List<String> names(JsonNode t) {
        List<String> out = new ArrayList<>();
        t.get("properties").forEach(p -> out.add(p.get("name").asText()));
        return out;
    }

    @Test
    void requiresAuth() throws Exception {
        call(null, HttpMethod.PUT, "/api/event-types/" + UUID.randomUUID(), "{\"name\":\"x\",\"icon\":\"Pill\"}", 401);
    }

    @Test
    void otherUserAddsField_andItCanBeLogged() throws Exception {
        JsonNode t = tracker(token(CARLEY));
        String jeremy = token(JEREMY);
        JsonNode out = edit(jeremy, t, t.get("name").asText(),
                field(prop(t, 0), "A") + "," + field(prop(t, 1), "B")
                        + ",{\"name\":\"C\",\"presetSlug\":\"text-short\",\"required\":true}", "", 200);
        assertThat(names(out)).containsExactly("A", "B", "C");
        assertThat(out.get("properties").get(2).get("required").asBoolean()).isTrue();
        assertThat(out.get("icon").asText()).isEqualTo("Heart");

        JsonNode logged = call(jeremy, HttpMethod.POST, "/api/logged-events", """
                {"eventTypeSlug":"%s","options":[{"propertyName":"C","value":"hi"}]}
                """.formatted(t.get("slug").asText()), 201);
        assertThat(logged.get("options").get(0).get("propertyId").asText()).isEqualTo(prop(out, 2));
        assertThat(logged.get("options").get(0).get("presetSlug").asText()).isEqualTo("text-short");
    }

    @Test
    void swapNamesAndReorder() throws Exception {
        String token = token(CARLEY);
        JsonNode t = tracker(token);
        JsonNode out = edit(token, t, t.get("name").asText(),
                field(prop(t, 1), "A") + "," + field(prop(t, 0), "B"), "", 200);
        assertThat(names(out)).containsExactly("A", "B");
        assertThat(prop(out, 0)).isEqualTo(prop(t, 1));
    }

    @Test
    void removedField_keepsPastValues_evenWhenEntryIsEdited_andNameIsReusable() throws Exception {
        String token = token(CARLEY);
        JsonNode t = tracker(token);
        String slug = t.get("slug").asText();
        JsonNode entry = call(token, HttpMethod.POST, "/api/logged-events", """
                {"eventTypeSlug":"%s","options":[{"propertyName":"A","value":"old-a"},{"propertyName":"B","value":"old-b"}]}
                """.formatted(slug), 201);
        String entryPath = "/api/logged-events/" + entry.get("id").asText();

        // Remove A and, in the same save, add a new field also called A.
        JsonNode out = edit(token, t, t.get("name").asText(),
                field(prop(t, 1), "B") + ",{\"name\":\"A\",\"presetSlug\":\"text-long\"}",
                "\"" + prop(t, 0) + "\"", 200);
        assertThat(names(out)).containsExactly("B", "A");
        assertThat(names(call(token, HttpMethod.GET, "/api/event-types/" + slug, null, 200)))
                .containsExactly("B", "A");

        JsonNode updated = call(token, HttpMethod.PUT, entryPath, """
                {"eventTypeSlug":"%s","options":[{"propertyId":"%s","value":"new-b"}]}
                """.formatted(slug, prop(t, 1)), 200);
        assertThat(updated.get("options")).hasSize(2);
        for (JsonNode o : updated.get("options")) {
            boolean isA = o.get("propertyId").asText().equals(prop(t, 0));
            assertThat(o.get("property").asText()).isEqualTo(isA ? "A" : "B");
            assertThat(o.get("value").asText()).isEqualTo(isA ? "old-a" : "new-b");
        }
    }

    @Test
    void fieldNotMentioned_isKept() throws Exception {
        String token = token(CARLEY);
        JsonNode t = tracker(token);
        JsonNode out = edit(token, t, t.get("name").asText(), field(prop(t, 1), "B"), "", 200);
        assertThat(names(out)).containsExactly("B", "A");
    }

    @Test
    void conflicts() throws Exception {
        String token = token(CARLEY);
        JsonNode t = tracker(token);
        JsonNode other = tracker(token);
        String name = t.get("name").asText();
        // duplicate field name; another tracker's field; another tracker's name
        edit(token, t, name, field(prop(t, 0), "Same") + "," + field(prop(t, 1), "Same"), "", 409);
        edit(token, t, name, field(prop(other, 0), "A"), "", 409);
        edit(token, t, other.get("name").asText(), "", "", 409);
        // nothing was half-applied
        assertThat(names(call(token, HttpMethod.GET, "/api/event-types/" + t.get("slug").asText(), null, 200)))
                .containsExactly("A", "B");
    }

    @Test
    void rename_keepsSlug_andFreesTheOldName() throws Exception {
        String token = token(CARLEY);
        JsonNode t = tracker(token);
        String oldName = t.get("name").asText();
        JsonNode out = edit(token, t, "Renamed " + UUID.randomUUID(), "", "", 200);
        assertThat(out.get("slug").asText()).isEqualTo(t.get("slug").asText());

        JsonNode again = call(token, HttpMethod.POST, "/api/event-types",
                "{\"name\":\"" + oldName + "\",\"icon\":\"Pill\"}", 201);
        assertThat(again.get("slug").asText()).isEqualTo(t.get("slug").asText() + "-2");
    }

    @Test
    void builtInIsEditable_butWeightHeightAndCategoriesAreNot() throws Exception {
        String token = token(CARLEY);
        JsonNode headache = call(token, HttpMethod.GET, "/api/event-types/headache", null, 200);
        assertThat(headache.get("editable").asBoolean()).isTrue();
        String extra = "Extra " + UUID.randomUUID();
        JsonNode out = edit(token, headache, headache.get("name").asText(),
                "{\"name\":\"" + extra + "\",\"presetSlug\":\"text-short\"}", "", 200);
        assertThat(names(out)).contains(extra);

        for (String slug : List.of("weight", "height", "health")) {
            JsonNode locked = call(token, HttpMethod.GET, "/api/event-types/" + slug, null, 200);
            assertThat(locked.get("editable").asBoolean()).isFalse();
            edit(token, locked, "X", "", "", 403);
        }
    }
}
