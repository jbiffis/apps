package com.biffis.tracker.exception;

/** Maps to HTTP 503 {"error":"unavailable"}: an optional outside service is off or not answering. */
public class UnavailableException extends RuntimeException {
    public UnavailableException(String message) {
        super(message);
    }
}
