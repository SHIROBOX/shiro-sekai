package com.shirosekai.feedback;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.mail.Address;
import jakarta.mail.BodyPart;
import jakarta.mail.Multipart;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import java.util.Properties;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(FeedbackController.class)
@Import(FeedbackService.class)
@TestPropertySource(properties = {
        "spring.mail.host=smtp.gmail.com",
        "spring.mail.username=sender@shiro-sekai.work",
        "spring.mail.password=test-app-password",
        "app.feedback.recipient=shirobox.jp@gmail.com",
        "app.feedback.subject=คุณได้รับ คำแนะนำจาก shiro-sekai.work"
})
class FeedbackControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private JavaMailSender mailSender;

    @Test
    void sendsEmailToConfiguredRecipientWithSubjectBodyAndAttachment() throws Exception {
        MimeMessage mimeMessage = new MimeMessage(Session.getInstance(new Properties()));
        when(mailSender.createMimeMessage()).thenReturn(mimeMessage);

        MockMultipartFile image = new MockMultipartFile(
                "attachment",
                "screenshot.png",
                "image/png",
                new byte[] { (byte) 0x89, 0x50, 0x4E, 0x47 });

        mockMvc.perform(multipart("/api/feedback")
                        .file(image)
                        .param("reporterName", "ชิโร่ ทดสอบ")
                        .param("reporterEmail", "tester@example.com")
                        .param("topic", "BUG")
                        .param("details", "พบปัญหาปุ่ม export ในหน้า Swiss Round"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("SENT"))
                .andExpect(jsonPath("$.recipient").value("shirobox.jp@gmail.com"))
                .andExpect(jsonPath("$.subject").value("คุณได้รับ คำแนะนำจาก shiro-sekai.work"));

        ArgumentCaptor<MimeMessage> captor = ArgumentCaptor.forClass(MimeMessage.class);
        verify(mailSender).send(captor.capture());
        MimeMessage sent = captor.getValue();

        assertThat(sent.getSubject()).isEqualTo("คุณได้รับ คำแนะนำจาก shiro-sekai.work");
        assertThat(sent.getAllRecipients()).extracting(Address::toString).containsExactly("shirobox.jp@gmail.com");
        assertThat(sent.getReplyTo()).extracting(Address::toString).containsExactly("tester@example.com");

        Object content = sent.getContent();
        assertThat(content).isInstanceOf(Multipart.class);
        String bodyText = extractAllText((Multipart) content);
        assertThat(bodyText).contains("ชิโร่ ทดสอบ");
        assertThat(bodyText).contains("tester@example.com");
        assertThat(bodyText).contains("แจ้งปัญหา");
        assertThat(bodyText).contains("พบปัญหาปุ่ม export ในหน้า Swiss Round");
    }

    @Test
    void acceptsFeedbackWithoutOptionalAttachment() throws Exception {
        MimeMessage mimeMessage = new MimeMessage(Session.getInstance(new Properties()));
        when(mailSender.createMimeMessage()).thenReturn(mimeMessage);

        mockMvc.perform(multipart("/api/feedback")
                        .param("reporterName", "คุณเอ")
                        .param("reporterEmail", "usera@example.com")
                        .param("topic", "SUGGESTION")
                        .param("details", "อยากให้เพิ่มปุ่ม Dark Mode"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("SENT"));

        verify(mailSender).send(mimeMessage);
    }

    @Test
    void rejectsInvalidEmailAndNonImageAttachment() throws Exception {
        mockMvc.perform(multipart("/api/feedback")
                        .param("reporterName", "คุณเอ")
                        .param("reporterEmail", "not-an-email")
                        .param("topic", "SUGGESTION")
                        .param("details", "รายละเอียด"))
                .andExpect(status().isBadRequest());

        MockMultipartFile script = new MockMultipartFile(
                "attachment",
                "payload.txt",
                "text/plain",
                "hello".getBytes());

        mockMvc.perform(multipart("/api/feedback")
                        .file(script)
                        .param("reporterName", "คุณเอ")
                        .param("reporterEmail", "usera@example.com")
                        .param("topic", "SUGGESTION")
                        .param("details", "รายละเอียด"))
                .andExpect(status().isBadRequest());
    }

    private static String extractAllText(Multipart multipart) throws Exception {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < multipart.getCount(); i++) {
            BodyPart part = multipart.getBodyPart(i);
            Object partContent = part.getContent();
            if (partContent instanceof String s) {
                sb.append(s).append('\n');
            } else if (partContent instanceof Multipart nested) {
                sb.append(extractAllText(nested));
            }
        }
        return sb.toString();
    }
}
