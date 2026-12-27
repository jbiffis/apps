package com.biffis.tracker.service;

import com.biffis.tracker.dto.DosingDraft;
import com.biffis.tracker.exception.UnavailableException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.net.InetSocketAddress;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Against a local stand-in for the Claude API: checks what we send and how replies are handled. */
class DosingTextParserTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    private final AtomicReference<String> sent = new AtomicReference<>();
    private volatile int status = 200;
    private volatile String reply;
    private HttpServer server;
    private DosingTextParser parser;

    @BeforeEach
    void start() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", ex -> {
            sent.set(new String(ex.getRequestBody().readAllBytes()));
            byte[] out = reply.getBytes();
            ex.getResponseHeaders().add("Content-Type", "application/json");
            ex.sendResponseHeaders(status, out.length);
            ex.getResponseBody().write(out);
            ex.close();
        });
        server.start();
        parser = new DosingTextParser("test-key", "http://127.0.0.1:" + server.getAddress().getPort());
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    private static String message(String stopReason, String text) throws Exception {
        return JSON.writeValueAsString(Map.of(
                "id", "msg_1", "type", "message", "role", "assistant", "model", "m",
                "content", List.of(Map.of("type", "text", "text", text)),
                "stop_reason", stopReason,
                "usage", Map.of("input_tokens", 1, "output_tokens", 1)));
    }

    @Test
    void sendsOnlyTheText_andMapsTheReply() throws Exception {
        reply = message("end_turn", """
                {"doseMin":1,"doseMax":2,"doseUnit":"tablet","intervalMinHours":4,"intervalMaxHours":6,
                 "timesPerDay":null,"asNeeded":true,"maxPerDay":8,"durationDays":null,
                 "instructions":"with food","notes":[]}""");

        DosingDraft d = parser.parse("Take 1-2 tablets every 4-6 hours as needed");

        assertThat(d.doseMin()).isEqualByComparingTo("1");
        assertThat(d.doseMax()).isEqualByComparingTo("2");
        assertThat(d.intervalMinMinutes()).isEqualTo(240);
        assertThat(d.intervalMaxMinutes()).isEqualTo(360);
        assertThat(d.timesPerDay()).isNull();
        assertThat(d.asNeeded()).isTrue();
        assertThat(d.maxPerDay()).isEqualByComparingTo("8");

        JsonNode body = JSON.readTree(sent.get());
        assertThat(body.get("messages")).hasSize(1);
        assertThat(body.get("messages").get(0).findValuesAsText("text").isEmpty()
                ? body.get("messages").get(0).get("content").asText()
                : body.get("messages").get(0).findValuesAsText("text").get(0))
                .isEqualTo("<label_text>\nTake 1-2 tablets every 4-6 hours as needed\n</label_text>");
        assertThat(body.has("metadata")).isFalse();
        assertThat(body.get("output_config").get("format").get("type").asText()).isEqualTo("json_schema");
        assertThat(body.get("output_config").get("effort").asText()).isEqualTo("medium");
        assertThat(body.get("fallbacks").asText()).isEqualTo("default");
    }

    @Test
    void nonsenseValues_areDropped() throws Exception {
        reply = message("end_turn", """
                {"doseMin":0,"doseMax":null,"doseUnit":"spoonful","intervalMinHours":-1,"intervalMaxHours":null,
                 "timesPerDay":0,"asNeeded":null,"maxPerDay":null,"durationDays":null,
                 "instructions":" ","notes":["Unit not listed"]}""");
        DosingDraft d = parser.parse("a spoonful");
        assertThat(d.doseMin()).isNull();
        assertThat(d.doseUnit()).isNull();
        assertThat(d.intervalMinMinutes()).isNull();
        assertThat(d.timesPerDay()).isNull();
        assertThat(d.instructions()).isNull();
        assertThat(d.notes()).containsExactly("Unit not listed");
    }

    @Test
    void unusableReplies_areUnavailable() throws Exception {
        for (String stop : List.of("refusal", "max_tokens", "schema_enforcement_failed")) {
            reply = message(stop, "{\"doseMin\":");
            assertThatThrownBy(() -> parser.parse("x")).isInstanceOf(UnavailableException.class);
        }
        reply = message("end_turn", "not json");
        assertThatThrownBy(() -> parser.parse("x")).isInstanceOf(UnavailableException.class);
        status = 401;
        reply = "{\"type\":\"error\",\"error\":{\"type\":\"authentication_error\",\"message\":\"no\"}}";
        assertThatThrownBy(() -> parser.parse("x")).isInstanceOf(UnavailableException.class);
    }

    @Test
    void noKey_isUnavailable() {
        DosingTextParser off = new DosingTextParser("", "");
        assertThat(off.isAvailable()).isFalse();
        assertThatThrownBy(() -> off.parse("x")).isInstanceOf(UnavailableException.class);
    }
}
