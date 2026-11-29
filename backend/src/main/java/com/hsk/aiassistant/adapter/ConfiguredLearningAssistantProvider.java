package com.hsk.aiassistant.adapter;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hsk.aiassistant.dto.AiVocabAutofillItemDto;
import com.hsk.aiassistant.port.AssistantAnswerResult;
import com.hsk.aiassistant.port.LearningAssistantProvider;
import com.hsk.aiassistant.service.AiTopicVocabCatalog;
import com.hsk.common.api.ApiErrorCode;
import com.hsk.common.api.ApiException;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Adapter cấu hình dịch vụ trợ lý AI học tiếng Trung (HTT-10-CN-004).
 *
 * <p>Kiến trúc Multi-Provider:
 * - Hỗ trợ Google Gemini (gemini-3.1-flash-lite, gemini-3.8-flash, gemini-flash-latest) - Trợ lý thông minh, phân tích ngữ pháp sâu.
 * - Hỗ trợ Groq Cloud (llama-3.3-70b-versatile, qwen) - Tốc độ suy luận LPU cực nhanh.
 * - Hỗ trợ OpenAI Chat Completions (gpt-4o-mini).
 * - Mặc định "fake" trong môi trường test/local để chạy tất định không phụ thuộc mạng ngoài.
 * - Tự động nhận diện khóa (auto-routing):
 *   + Key bắt đầu bằng "AQ." hoặc "AIza" -> Google Gemini
 *   + Key bắt đầu bằng "gsk_" -> Groq
 *   + Key bắt đầu bằng "sk-" -> OpenAI
 */
@Component
public class ConfiguredLearningAssistantProvider implements LearningAssistantProvider {

    private static final Logger log = LoggerFactory.getLogger(ConfiguredLearningAssistantProvider.class);

    private static final String POLITE_REFUSAL_MESSAGE =
            "Xin lỗi bạn, tôi là trợ lý AI chuyên hỗ trợ học tiếng Trung. Tôi chỉ có thể giải đáp các câu hỏi "
                    + "về từ vựng, ngữ pháp, phát âm và kiến thức học tiếng Trung. Bạn vui lòng đặt câu hỏi liên quan "
                    + "đến việc học tiếng Trung để tôi có thể hỗ trợ bạn tốt nhất nhé!";

    private static final int MAX_RESPONSE_LENGTH = 5000;

    private final String providerMode;
    private final String apiKey;
    private final String baseUrl;
    private final String model;
    private final String geminiModel;
    private final String googleBaseUrl;
    private final int timeoutMs;
    private final HttpClient httpClient;
    private final ObjectMapper objectMapper;

    @Autowired
    public ConfiguredLearningAssistantProvider(
            @Value("${app.ai-assistant.provider:auto}") String providerMode,
            @Value("${app.ai-assistant.api-key:}") String apiKey,
            @Value("${app.ai-assistant.base-url:}") String baseUrl,
            @Value("${app.ai-assistant.model:}") String model,
            @Value("${app.ai-assistant.gemini-model:gemini-3.1-flash-lite}") String geminiModel,
            @Value("${app.ai-assistant.google-base-url:https://generativelanguage.googleapis.com/v1beta}") String googleBaseUrl,
            @Value("${app.ai-assistant.timeout-ms:20000}") int timeoutMs
    ) {
        String effectiveApiKey = apiKey != null ? apiKey.trim() : "";
        String trimmedMode = (providerMode != null && !providerMode.isBlank()) ? providerMode.trim().toLowerCase(Locale.ROOT) : "auto";
        this.apiKey = effectiveApiKey;
        this.geminiModel = (geminiModel != null && !geminiModel.isBlank()) ? geminiModel.trim() : "gemini-3.1-flash-lite";
        this.googleBaseUrl = (googleBaseUrl != null && !googleBaseUrl.isBlank()) ? googleBaseUrl.trim().replaceAll("/+$", "") : "https://generativelanguage.googleapis.com/v1beta";
        this.timeoutMs = Math.min(Math.max(timeoutMs, 1000), 25000);

        if ("auto".equals(trimmedMode)) {
            if (this.apiKey.isBlank()) {
                this.providerMode = "fake";
            } else if (this.apiKey.startsWith("AQ.") || this.apiKey.startsWith("AIza")) {
                this.providerMode = "google";
            } else if (this.apiKey.startsWith("gsk_")) {
                this.providerMode = "groq";
            } else {
                this.providerMode = "openai";
            }
        } else {
            this.providerMode = trimmedMode;
        }

        if ("groq".equals(this.providerMode)) {
            this.baseUrl = (baseUrl != null && !baseUrl.isBlank() && !baseUrl.contains("openai.com"))
                    ? baseUrl.trim().replaceAll("/+$", "")
                    : "https://api.groq.com/openai/v1";
            this.model = (model != null && !model.isBlank() && !"gpt-4o-mini".equals(model))
                    ? model.trim()
                    : "llama-3.3-70b-versatile";
        } else {
            this.baseUrl = (baseUrl != null && !baseUrl.isBlank()) ? baseUrl.trim().replaceAll("/+$", "") : "https://api.openai.com/v1";
            this.model = (model != null && !model.isBlank()) ? model.trim() : "gpt-4o-mini";
        }

        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofMillis(this.timeoutMs))
                .build();
        this.objectMapper = new ObjectMapper();

        log.info("Khởi tạo ConfiguredLearningAssistantProvider: providerMode={}, model={}, geminiModel={}",
                this.providerMode, this.model, this.geminiModel);
    }

    public ConfiguredLearningAssistantProvider(
            String providerMode,
            String apiKey,
            String baseUrl,
            String model,
            int timeoutMs
    ) {
        this(providerMode, apiKey, baseUrl, model, "gemini-3.1-flash-lite", "https://generativelanguage.googleapis.com/v1beta", timeoutMs);
    }

    @Override
    public AssistantAnswerResult answer(String systemPrompt, String question) {
        if ("fake".equals(providerMode) || "mock".equals(providerMode)) {
            return answerFake(systemPrompt, question);
        }

        if ("google".equals(providerMode) || "gemini".equals(providerMode)) {
            return answerGoogleGemini(systemPrompt, question);
        }

        return answerOpenAi(systemPrompt, question);
    }

    /**
     * Giả lập phản hồi trợ lý AI tất định phục vụ kiểm thử và môi trường phát triển (IMP-02).
     */
    private AssistantAnswerResult answerFake(String systemPrompt, String question) {
        if (question == null) {
            throw new ApiException(ApiErrorCode.INVALID_AI_QUESTION);
        }

        // Kịch bản mô phỏng lỗi dịch vụ bên ngoài (HTT-10-CN-004-TC-04)
        if (question.contains("SIMULATE_ERROR") || question.contains("SIMULATE_TIMEOUT")) {
            log.warn("Mô phỏng lỗi hoặc quá thời gian từ dịch vụ AI bên ngoài");
            throw new ApiException(ApiErrorCode.AI_PROVIDER_UNAVAILABLE, "Dịch vụ trợ lý AI tạm thời không khả dụng, vui lòng thử lại sau");
        }

        // Kịch bản sinh hoặc autofill từ vựng qua AI dưới dạng JSON mảng
        if (systemPrompt != null && systemPrompt.contains("DUY NHẤT một mảng JSON")) {
            return answerFakeVocabJson(question);
        }

        // Kiểm tra phạm vi chủ đề (HTT-10-CN-004-TC-05)
        if (isOutOfScopeQuestion(question)) {
            return new AssistantAnswerResult(false, POLITE_REFUSAL_MESSAGE);
        }

        // Kịch bản thành công chuẩn về trợ từ 了 (HTT-10-CN-004-TC-01)
        if (question.contains("了") || question.toLowerCase(Locale.ROOT).contains("khi nào dùng 了")) {
            String answer = "Trợ từ '了' (le) trong tiếng Trung thường được dùng trong hai trường hợp chính:\n\n"
                    + "1. Biểu thị động tác đã hoàn thành hoặc thực hiện xong (đặt sau động từ):\n"
                    + "   - Ví dụ: 我吃了早饭。(Wǒ chī le zǎofàn - Tôi đã ăn bữa sáng rồi).\n"
                    + "   - Phủ định: Dùng 没 / 没有 (không dùng 不) và bỏ '了': 我没吃早饭。(Tôi chưa ăn sáng).\n\n"
                    + "2. Biểu thị sự xuất hiện tình huống mới hoặc thay đổi trạng thái (đặt ở cuối câu):\n"
                    + "   - Ví dụ: 下雨了。(Xià yǔ le - Mưa rồi / Trời bắt đầu mưa rồi).\n"
                    + "   - Ví dụ: 我有钱了。(Wǒ yǒu qián le - Tôi có tiền rồi - trước đó không có).\n\n"
                    + "3. Cấu trúc ngữ pháp đặc biệt: 太...了 (quá... rồi):\n"
                    + "   - Ví dụ: 太好了！(Tài hǎo le - Tốt quá rồi!).\n"
                    + "   - Cấu trúc 快要...了 / 要...了 (sắp... rồi): 火车要来了。(Tàu hỏa sắp đến rồi).";
            return new AssistantAnswerResult(true, answer);
        }

        // Phản hồi giả lập tổng quát cho các câu hỏi tiếng Trung khác
        String generalAnswer = "Cảm ơn bạn đã đặt câu hỏi về việc học tiếng Trung!\n\n"
                + "Đối với thắc mắc của bạn: Trong tiếng Trung, việc nắm vững cấu trúc ngữ pháp cơ bản (Chủ ngữ + Thời gian + Địa điểm + Động từ + Tân ngữ) "
                + "và ghi nhớ từ vựng theo cụm từ (collocations) là rất quan trọng.\n\n"
                + "Ví dụ minh họa:\n"
                + "- 我明天在学校学习汉语。(Wǒ míngtiān zài xuéxiào xuéxí Hànyǔ - Ngày mai tôi học tiếng Trung ở trường).\n\n"
                + "Nếu bạn cần giải thích chi tiết hơn về một từ vựng hay điểm ngữ pháp cụ thể, hãy cho tôi biết nhé!";
        return new AssistantAnswerResult(true, generalAnswer);
    }

    /**
     * Giả lập phản hồi JSON từ vựng khi gọi từ AiVocabAssistantService.
     */
    private AssistantAnswerResult answerFakeVocabJson(String question) {
        Matcher topicMatcher = Pattern.compile("đúng\\s+(\\d+)\\s+từ vựng tiếng Trung.*chủ đề:?\\s*(.+)", Pattern.CASE_INSENSITIVE).matcher(question);
        if (topicMatcher.find()) {
            int count = Integer.parseInt(topicMatcher.group(1));
            String topic = topicMatcher.group(2).trim();
            List<AiVocabAutofillItemDto> items = AiTopicVocabCatalog.getWordsForTopic(topic, count);
            try {
                return new AssistantAnswerResult(true, objectMapper.writeValueAsString(items));
            } catch (Exception e) {
                return new AssistantAnswerResult(true, "[]");
            }
        }

        Matcher autofillMatcher = Pattern.compile("từ vựng chữ Hán sau:\\s*[\"']?([^\"'\\n]+)[\"']?", Pattern.CASE_INSENSITIVE).matcher(question);
        if (autofillMatcher.find()) {
            String word = autofillMatcher.group(1).trim();
            AiVocabAutofillItemDto item = AiTopicVocabCatalog.autofillWord(word);
            try {
                return new AssistantAnswerResult(true, objectMapper.writeValueAsString(List.of(item)));
            } catch (Exception e) {
                return new AssistantAnswerResult(true, "[]");
            }
        }

        List<AiVocabAutofillItemDto> defaultItems = AiTopicVocabCatalog.getWordsForTopic(question, 10);
        try {
            return new AssistantAnswerResult(true, objectMapper.writeValueAsString(defaultItems));
        } catch (Exception e) {
            return new AssistantAnswerResult(true, "[]");
        }
    }

    private boolean isOutOfScopeQuestion(String question) {
        String lower = question.toLowerCase(Locale.ROOT);
        return lower.contains("nấu ăn")
                || lower.contains("công thức")
                || lower.contains("món ăn")
                || lower.contains("làm bánh")
                || lower.contains("bóng đá")
                || lower.contains("thời tiết hôm nay")
                || lower.contains("lập trình java")
                || lower.contains("viết code");
    }

    /**
     * Gọi Google Gemini generateContent API cho câu hỏi trợ lý AI.
     */
    private AssistantAnswerResult answerGoogleGemini(String systemPrompt, String question) {
        if (apiKey.isBlank()) {
            log.warn("Dịch vụ trợ lý AI chưa được cấu hình API Key, chuyển sang fake");
            return answerFake(systemPrompt, question);
        }

        List<String> modelsToTry = List.of(geminiModel, "gemini-3.8-flash", "gemini-flash-latest");

        for (String currentModel : modelsToTry) {
            String targetUri = googleBaseUrl + "/models/" + currentModel + ":generateContent?key=" + apiKey;
            try {
                Map<String, Object> systemInstruction = Map.of(
                        "parts", List.of(Map.of("text", systemPrompt != null ? systemPrompt : ""))
                );
                Map<String, Object> userContent = Map.of(
                        "role", "user",
                        "parts", List.of(Map.of("text", question != null ? question : ""))
                );
                Map<String, Object> requestPayload = Map.of(
                        "system_instruction", systemInstruction,
                        "contents", List.of(userContent)
                );

                byte[] requestBytes = objectMapper.writeValueAsBytes(requestPayload);

                HttpRequest request = HttpRequest.newBuilder()
                        .uri(URI.create(targetUri))
                        .header("Content-Type", "application/json")
                        .timeout(Duration.ofMillis(timeoutMs))
                        .POST(HttpRequest.BodyPublishers.ofByteArray(requestBytes))
                        .build();

                HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());

                if (response.statusCode() == 200) {
                    JsonNode rootNode = objectMapper.readTree(response.body());
                    JsonNode candidates = rootNode.path("candidates");
                    if (candidates.isArray() && !candidates.isEmpty()) {
                        String content = candidates.get(0).path("content").path("parts").get(0).path("text").asText("");
                        if (content.length() > MAX_RESPONSE_LENGTH) {
                            content = content.substring(0, MAX_RESPONSE_LENGTH);
                        }
                        boolean inScope = !isOutOfScopeQuestion(question);
                        return new AssistantAnswerResult(inScope, content);
                    }
                } else {
                    log.warn("Google Gemini (model {}) trả mã lỗi HTTP: {}", currentModel, response.statusCode());
                }
            } catch (Exception e) {
                log.warn("Lỗi khi kết nối Google Gemini AI Assistant (model {}): {}", currentModel, e.getMessage());
            }
        }

        log.info("Google Gemini không phản hồi, tự động kích hoạt trợ lý AI dự phòng (fallback)");
        return answerFake(systemPrompt, question);
    }

    /**
     * Gọi API tương thích OpenAI Chat Completions (hỗ trợ OpenAI và Groq).
     */
    private AssistantAnswerResult answerOpenAi(String systemPrompt, String question) {
        if (apiKey.isBlank()) {
            log.warn("Dịch vụ trợ lý AI chưa được cấu hình API Key");
            throw new ApiException(ApiErrorCode.AI_PROVIDER_UNAVAILABLE, "Dịch vụ trợ lý AI chưa được cấu hình khóa truy cập");
        }

        try {
            Map<String, Object> requestPayload = Map.of(
                    "model", model,
                    "messages", List.of(
                            Map.of("role", "system", "content", systemPrompt != null ? systemPrompt : ""),
                            Map.of("role", "user", "content", question != null ? question : "")
                    ),
                    "max_tokens", 1500,
                    "temperature", 0.5
            );

            String requestBody = objectMapper.writeValueAsString(requestPayload);

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(baseUrl + "/chat/completions"))
                    .header("Content-Type", "application/json")
                    .header("Authorization", "Bearer " + apiKey)
                    .timeout(Duration.ofMillis(timeoutMs))
                    .POST(HttpRequest.BodyPublishers.ofString(requestBody))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());

            if (response.statusCode() >= 400) {
                log.warn("Dịch vụ AI trả về mã lỗi HTTP: {}", response.statusCode());
                throw new ApiException(ApiErrorCode.AI_PROVIDER_UNAVAILABLE, "Dịch vụ trợ lý AI tạm thời không khả dụng, vui lòng thử lại sau");
            }

            JsonNode rootNode = objectMapper.readTree(response.body());
            JsonNode choices = rootNode.path("choices");
            if (!choices.isArray() || choices.isEmpty()) {
                log.warn("Phản hồi từ dịch vụ AI không hợp lệ: choices rỗng");
                throw new ApiException(ApiErrorCode.AI_PROVIDER_UNAVAILABLE, "Dịch vụ trợ lý AI trả về kết quả không hợp lệ");
            }

            String content = choices.get(0).path("message").path("content").asText("");
            if (content.length() > MAX_RESPONSE_LENGTH) {
                content = content.substring(0, MAX_RESPONSE_LENGTH);
            }

            boolean inScope = !isOutOfScopeQuestion(question);

            return new AssistantAnswerResult(inScope, content);
        } catch (HttpTimeoutException e) {
            log.warn("Gọi dịch vụ AI quá thời gian chờ (timeout)");
            throw new ApiException(ApiErrorCode.AI_PROVIDER_UNAVAILABLE, "Dịch vụ trợ lý AI phản hồi quá thời gian cho phép");
        } catch (IOException | InterruptedException e) {
            if (e instanceof InterruptedException) {
                Thread.currentThread().interrupt();
            }
            log.warn("Lỗi kết nối khi gọi dịch vụ AI: {}", e.getClass().getSimpleName());
            throw new ApiException(ApiErrorCode.AI_PROVIDER_UNAVAILABLE, "Không thể kết nối đến dịch vụ trợ lý AI");
        }
    }
}
