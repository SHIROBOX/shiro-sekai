package com.shirosekai.feedback;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/feedback")
@Validated
public class FeedbackController {

    public record FeedbackResponse(String status, String recipient, String subject) {
    }

    private final FeedbackService feedbackService;

    public FeedbackController(FeedbackService feedbackService) {
        this.feedbackService = feedbackService;
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public FeedbackResponse submit(
            @RequestParam("reporterName") @NotBlank @Size(max = 120) String reporterName,
            @RequestParam("reporterEmail") @NotBlank @Email @Size(max = 180) String reporterEmail,
            @RequestParam("topic") @NotBlank String topicRaw,
            @RequestParam("details") @NotBlank @Size(max = 5000) String details,
            @RequestParam(value = "attachment", required = false) MultipartFile attachment) {

        FeedbackTopic topic = parseTopic(topicRaw);
        feedbackService.sendFeedback(reporterName, reporterEmail, topic, details, attachment);
        return new FeedbackResponse(
                "SENT",
                feedbackService.getRecipientEmail(),
                feedbackService.getEmailSubject());
    }

    private static FeedbackTopic parseTopic(String raw) {
        String normalized = raw.trim();
        if ("แจ้งปัญหา".equals(normalized) || "BUG".equalsIgnoreCase(normalized)) {
            return FeedbackTopic.BUG;
        }
        if ("เสนอแนะ".equals(normalized) || "SUGGESTION".equalsIgnoreCase(normalized)) {
            return FeedbackTopic.SUGGESTION;
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_TOPIC");
    }
}
