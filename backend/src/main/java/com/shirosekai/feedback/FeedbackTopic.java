package com.shirosekai.feedback;

/**
 * Supported submission topics for the Feedback / Suggestion form.
 */
public enum FeedbackTopic {
    BUG("แจ้งปัญหา"),
    SUGGESTION("เสนอแนะ");

    private final String thaiLabel;

    FeedbackTopic(String thaiLabel) {
        this.thaiLabel = thaiLabel;
    }

    public String getThaiLabel() {
        return thaiLabel;
    }
}
