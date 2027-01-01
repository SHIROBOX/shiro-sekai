package com.shirosekai.feedback;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import java.io.IOException;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpStatus;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
public class FeedbackService {

    private static final Logger log = LoggerFactory.getLogger(FeedbackService.class);
    private static final long MAX_IMAGE_BYTES = 5L * 1024L * 1024L;
    private static final Set<String> ALLOWED_IMAGE_TYPES = Set.of(
            "image/png",
            "image/jpeg",
            "image/jpg",
            "image/webp",
            "image/gif");
    private static final ZoneId BANGKOK_ZONE = ZoneId.of("Asia/Bangkok");
    private static final DateTimeFormatter TIMESTAMP_FORMAT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss z");

    private final ObjectProvider<JavaMailSender> mailSenderProvider;
    private final String mailHost;
    private final String mailUsername;
    private final String mailPassword;
    private final String recipientEmail;
    private final String fromEmail;
    private final String emailSubject;

    public FeedbackService(
            ObjectProvider<JavaMailSender> mailSenderProvider,
            @Value("${spring.mail.host:}") String mailHost,
            @Value("${spring.mail.username:}") String mailUsername,
            @Value("${spring.mail.password:}") String mailPassword,
            @Value("${app.feedback.recipient:shirobox.jp@gmail.com}") String recipientEmail,
            @Value("${app.feedback.from:}") String fromEmail,
            @Value("${app.feedback.subject:คุณได้รับ คำแนะนำจาก shiro-sekai.work}") String emailSubject) {
        this.mailSenderProvider = mailSenderProvider;
        this.mailHost = mailHost;
        this.mailUsername = mailUsername;
        this.mailPassword = mailPassword;
        this.recipientEmail = recipientEmail;
        this.fromEmail = StringUtils.hasText(fromEmail) ? fromEmail : recipientEmail;
        this.emailSubject = emailSubject;
    }

    public String getRecipientEmail() {
        return recipientEmail;
    }

    public String getEmailSubject() {
        return emailSubject;
    }

    public void sendFeedback(
            String reporterName,
            String reporterEmail,
            FeedbackTopic topic,
            String details,
            MultipartFile attachment) {

        validateAttachment(attachment);

        JavaMailSender mailSender = mailSenderProvider.getIfAvailable();
        if (mailSender == null || !isSmtpConfigured()) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "MAIL_NOT_CONFIGURED");
        }

        String cleanName = sanitizeSingleLine(reporterName);
        String cleanEmail = sanitizeSingleLine(reporterEmail);
        String cleanDetails = details == null ? "" : details.trim();

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(fromEmail);
            helper.setTo(recipientEmail);
            helper.setReplyTo(cleanEmail);
            helper.setSubject(emailSubject);

            boolean hasFile = attachment != null && !attachment.isEmpty();
            String attachmentNote = hasFile
                    ? sanitizeFilename(attachment.getOriginalFilename()) + " (" + formatSize(attachment.getSize()) + ")"
                    : "ไม่มี";

            String body = """
                    ได้รับข้อความข้อเสนอแนะจาก shiro-sekai.work

                    ชื่อผู้แจ้ง: %s
                    Email ผู้แจ้ง: %s
                    เรื่องที่แจ้ง: %s
                    เวลาที่ส่ง: %s

                    รายละเอียด:
                    %s

                    รูปภาพแนบ: %s
                    """.formatted(
                    cleanName,
                    cleanEmail,
                    topic.getThaiLabel(),
                    ZonedDateTime.now(BANGKOK_ZONE).format(TIMESTAMP_FORMAT),
                    cleanDetails,
                    attachmentNote);

            helper.setText(body, false);

            if (hasFile) {
                String filename = sanitizeFilename(attachment.getOriginalFilename());
                String contentType = StringUtils.hasText(attachment.getContentType())
                        ? attachment.getContentType()
                        : "application/octet-stream";
                byte[] bytes = attachment.getBytes();
                helper.addAttachment(filename, new ByteArrayResource(bytes), contentType);
            }

            mailSender.send(message);
        } catch (MessagingException | MailException | IOException ex) {
            log.error("Failed to send feedback email to {}", recipientEmail, ex);
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "MAIL_SEND_FAILED",
                    ex);
        }
    }

    private boolean isSmtpConfigured() {
        return StringUtils.hasText(mailHost)
                && StringUtils.hasText(mailUsername)
                && StringUtils.hasText(mailPassword);
    }

    private void validateAttachment(MultipartFile attachment) {
        if (attachment == null || attachment.isEmpty()) {
            return;
        }
        if (attachment.getSize() > MAX_IMAGE_BYTES) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "ATTACHMENT_TOO_LARGE");
        }
        String contentType = attachment.getContentType();
        if (!StringUtils.hasText(contentType) || !ALLOWED_IMAGE_TYPES.contains(contentType.toLowerCase())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "UNSUPPORTED_IMAGE_TYPE");
        }
    }

    private static String sanitizeSingleLine(String input) {
        if (input == null) {
            return "";
        }
        return input.replaceAll("[\\r\\n]+", " ").trim();
    }

    private static String sanitizeFilename(String original) {
        if (!StringUtils.hasText(original)) {
            return "attachment.png";
        }
        String base = original.replaceAll("[\\\\/\\r\\n]+", "_").trim();
        return base.isEmpty() ? "attachment.png" : base;
    }

    private static String formatSize(long bytes) {
        if (bytes < 1024) {
            return bytes + " B";
        }
        return String.format("%.1f KB", bytes / 1024.0);
    }
}
