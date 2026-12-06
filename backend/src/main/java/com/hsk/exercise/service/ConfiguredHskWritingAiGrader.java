package com.hsk.exercise.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Adapter chấm ngữ cảnh câu Viết HSK 3.0 theo lô bằng Gemini / Groq / OpenAI (tái sử dụng khóa API AI sẵn có).
 *
 * <p>Thiết kế phòng thủ:
 * <ul>
 *   <li>Tiền lọc tất định (không chứa chữ Hán hoặc quá dài) để không gọi AI lãng phí.</li>
 *   <li>Gom tối đa toàn bộ câu Viết của 1 bài thi vào DUY NHẤT 1 batch request với temperature = 0.0.</li>
 *   <li>Chạy hoàn toàn ngoài DB transaction; lỗi mạng / timeout / JSON sai sẽ fallback an toàn về Tầng 1.</li>
 * </ul>
 */
@Component
public class ConfiguredHskWritingAiGrader implements HskWritingAiGrader {

	private static final Logger log = LoggerFactory.getLogger(ConfiguredHskWritingAiGrader.class);

	private static final Pattern HANZI_PATTERN = Pattern.compile("[\\u4e00-\\u9fff]");
	private static final int MAX_STUDENT_ANSWER_LENGTH = 80;
	private static final int MAX_FEEDBACK_LENGTH = 260;

	private static final String SYSTEM_PROMPT = """
			Bạn là giám khảo chấm thi chứng chỉ tiếng Trung HSK chuẩn 3.0.
			Nhiệm vụ: Đánh giá câu trả lời chữ Hán của thí sinh cho các câu hỏi điền từ / viết chữ Hán khi câu trả lời KHÔNG trùng khớp chuỗi với đáp án tham khảo của giáo viên.

			QUY TẮC CHẤM CHẶT CHẼ:
			1. Kiểm tra ràng buộc Pinyin tại chỗ trống:
			   - Nếu tại chính vị trí chỗ trống trong câu chữ Hán hoặc dòng Pinyin có ghi phiên âm cụ thể bắt buộc cho từ bị khuyết (ví dụ: 儿子，（xǐ）完手再吃苹果吧。), thì chữ Hán thí sinh điền BẮT BUỘC phải đọc đúng phiên âm đó VÀ đúng nghĩa trong câu. Nếu khác phiên âm hoặc đồng âm khác nghĩa -> accepted = false.
			2. Ngữ cảnh mở (không có Pinyin cụ thể tại chỗ trống):
			   - Ví dụ: 你想喝（　　　）还是喝咖啡？ / Nǐ xiǎng hē ( ______ ) háishi hē kāfēi? (đáp án mẫu: 茶).
			   - Nếu thí sinh điền một từ/cụm chữ Hán giản thể KHÁC đáp án mẫu nhưng ĐÚNG ngữ pháp, ĐÚNG kết hợp từ (collocation), tự nhiên và hoàn toàn hợp lý với ngữ cảnh (ví dụ: 水, 牛奶, 果汁, 红茶, 绿茶, 奶茶, 可乐) -> accepted = true.
			3. CÁC TRƯỜNG HỢP BẮT BUỘC CHẤM accepted = false:
			   - Không phải chữ Hán giản thể hợp lệ, viết sai chính tả hoặc dùng từ không tồn tại.
			   - Trùng lặp vô nghĩa trong câu hỏi lựa chọn "...还是..." (ví dụ điền 咖啡 vào 你想喝（　　　）还是喝咖啡？).
			   - Sai ngữ pháp, sai từ loại, sai kết hợp động từ - tân ngữ (ví dụ: 喝苹果), hoặc vô nghĩa trong ngữ cảnh.
			   - Bỏ qua dấu câu thừa hoặc khoảng trắng nếu phần chữ Hán chính xác.

			ĐỊNH DẠNG TRẢ VỀ:
			Trả về DUY NHẤT một mảng JSON hợp lệ (KHÔNG markdown, KHÔNG giải thích ngoài JSON):
			[
			  {
			    "questionId": 123,
			    "accepted": true,
			    "feedback": "Nhận xét ngắn gọn 1 câu bằng tiếng Việt giải thích vì sao hợp ngữ cảnh hoặc chưa chính xác."
			  }
			]
			""";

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
	public ConfiguredHskWritingAiGrader(
			@Value("${app.hsk-writing-ai.provider:${app.ai-assistant.provider:auto}}") String providerMode,
			@Value("${app.hsk-writing-ai.api-key:${app.ai-assistant.api-key:}}") String apiKey,
			@Value("${app.hsk-writing-ai.base-url:${app.ai-assistant.base-url:}}") String baseUrl,
			@Value("${app.hsk-writing-ai.model:${app.ai-assistant.model:}}") String model,
			@Value("${app.hsk-writing-ai.gemini-model:${app.ai-assistant.gemini-model:gemini-3.1-flash-lite}}") String geminiModel,
			@Value("${app.hsk-writing-ai.google-base-url:${app.ai-assistant.google-base-url:https://generativelanguage.googleapis.com/v1beta}}") String googleBaseUrl,
			@Value("${app.hsk-writing-ai.timeout-ms:12000}") int timeoutMs
	) {
		String effectiveKey = apiKey != null ? apiKey.trim() : "";
		String trimmedMode = (providerMode != null && !providerMode.isBlank())
				? providerMode.trim().toLowerCase(Locale.ROOT)
				: "auto";
		this.apiKey = effectiveKey;
		this.geminiModel = (geminiModel != null && !geminiModel.isBlank())
				? geminiModel.trim()
				: "gemini-3.1-flash-lite";
		this.googleBaseUrl = (googleBaseUrl != null && !googleBaseUrl.isBlank())
				? googleBaseUrl.trim().replaceAll("/+$", "")
				: "https://generativelanguage.googleapis.com/v1beta";
		this.timeoutMs = Math.min(Math.max(timeoutMs, 2000), 20000);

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
			this.model = (model != null && !model.isBlank() && !"gpt-4o-mini".equals(model) && !model.startsWith("gemini-"))
					? model.trim()
					: "llama-3.3-70b-versatile";
		} else {
			this.baseUrl = (baseUrl != null && !baseUrl.isBlank())
					? baseUrl.trim().replaceAll("/+$", "")
					: "https://api.openai.com/v1";
			this.model = (model != null && !model.isBlank() && !model.startsWith("gemini-"))
					? model.trim()
					: "gpt-4o-mini";
		}

		this.httpClient = HttpClient.newBuilder()
				.connectTimeout(Duration.ofMillis(Math.min(this.timeoutMs, 6000)))
				.build();
		this.objectMapper = new ObjectMapper();
	}

	@Override
	public Map<Long, WritingAiVerdict> gradeBatch(List<WritingGradingCandidate> candidates) {
		if (candidates == null || candidates.isEmpty()) {
			return Collections.emptyMap();
		}

		Map<Long, WritingAiVerdict> results = new LinkedHashMap<>();
		List<WritingGradingCandidate> toSendToLlm = new ArrayList<>();

		// Tiền lọc tất định: chặn câu trả lời không có chữ Hán (VD: gõ Pinyin/tiếng Việt) hoặc quá dài
		for (WritingGradingCandidate item : candidates) {
			if (item == null || item.questionId() == null) continue;
			String ans = item.studentAnswer() != null ? item.studentAnswer().trim() : "";
			if (ans.isEmpty()) continue;

			if (!HANZI_PATTERN.matcher(ans).find()) {
				results.put(item.questionId(), new WritingAiVerdict(
						false,
						"Bài thi yêu cầu điền chữ Hán giản thể, không nhập phiên âm Pinyin hay chữ Latin."
				));
				continue;
			}
			if (ans.length() > MAX_STUDENT_ANSWER_LENGTH) {
				results.put(item.questionId(), new WritingAiVerdict(
						false,
						"Nội dung điền quá dài so với một chỗ trống trong câu HSK."
				));
				continue;
			}
			toSendToLlm.add(item);
		}

		if (toSendToLlm.isEmpty()) {
			return results;
		}

		if ("fake".equals(providerMode) || "mock".equals(providerMode) || "disabled".equals(providerMode) || apiKey.isBlank()) {
			return results;
		}

		try {
			String userPrompt = buildBatchUserPrompt(toSendToLlm);
			String rawJsonResponse = ("google".equals(providerMode) || "gemini".equals(providerMode))
					? callGoogleGemini(userPrompt)
					: callOpenAiCompatible(userPrompt);

			if (rawJsonResponse != null && !rawJsonResponse.isBlank()) {
				Map<Long, WritingAiVerdict> parsed = parseVerdictsJson(rawJsonResponse);
				Set<Long> allowedIds = new LinkedHashSet<>();
				for (WritingGradingCandidate c : toSendToLlm) {
					allowedIds.add(c.questionId());
				}
				for (Map.Entry<Long, WritingAiVerdict> entry : parsed.entrySet()) {
					if (allowedIds.contains(entry.getKey())) {
						results.put(entry.getKey(), entry.getValue());
					}
				}
			}
		} catch (Exception ex) {
			log.warn("AI writing contextual grading failed gracefully (falling back to exact match): {}", ex.getMessage());
		}

		return results;
	}

	private String buildBatchUserPrompt(List<WritingGradingCandidate> items) throws Exception {
		List<Map<String, Object>> payloadItems = new ArrayList<>();
		for (WritingGradingCandidate c : items) {
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("questionId", c.questionId());
			m.put("questionNumber", c.questionNumber());
			m.put("hskLevel", c.hskLevel());
			m.put("formatCode", c.formatCode());
			m.put("content", c.content() != null ? c.content() : "");
			if (c.pinyin() != null && !c.pinyin().isBlank()) {
				m.put("pinyin", c.pinyin());
			}
			m.put("referenceAnswers", c.referenceAnswers() != null ? c.referenceAnswers() : List.of());
			m.put("studentAnswer", c.studentAnswer());
			payloadItems.add(m);
		}
		return "Hãy chấm danh sách các câu Viết HSK sau và trả về mảng JSON tương ứng:\n"
				+ objectMapper.writeValueAsString(payloadItems);
	}

	private String callGoogleGemini(String userPrompt) {
		Set<String> modelsToTry = new LinkedHashSet<>();
		modelsToTry.add(geminiModel);
		modelsToTry.add("gemini-2.5-flash-lite");
		modelsToTry.add("gemini-flash-latest");

		for (String currentModel : modelsToTry) {
			String targetUri = googleBaseUrl + "/models/" + currentModel + ":generateContent?key=" + apiKey;
			try {
				Map<String, Object> requestPayload = Map.of(
						"system_instruction", Map.of("parts", List.of(Map.of("text", SYSTEM_PROMPT))),
						"contents", List.of(Map.of("role", "user", "parts", List.of(Map.of("text", userPrompt)))),
						"generationConfig", Map.of(
								"temperature", 0.0,
								"responseMimeType", "application/json"
						)
				);
				byte[] bodyBytes = objectMapper.writeValueAsBytes(requestPayload);
				HttpRequest req = HttpRequest.newBuilder()
						.uri(URI.create(targetUri))
						.header("Content-Type", "application/json")
						.timeout(Duration.ofMillis(timeoutMs))
						.POST(HttpRequest.BodyPublishers.ofByteArray(bodyBytes))
						.build();

				HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
				if (resp.statusCode() == 200) {
					JsonNode root = objectMapper.readTree(resp.body());
					JsonNode candidates = root.path("candidates");
					if (candidates.isArray() && !candidates.isEmpty()) {
						String text = candidates.get(0).path("content").path("parts").get(0).path("text").asText("");
						if (!text.isBlank()) {
							return text;
						}
					}
				} else {
					log.warn("Gemini writing grader model={} returned HTTP {}", currentModel, resp.statusCode());
				}
			} catch (InterruptedException ie) {
				Thread.currentThread().interrupt();
				return null;
			} catch (Exception ex) {
				log.warn("Gemini writing grader model={} error: {}", currentModel, ex.getMessage());
			}
		}
		return null;
	}

	private String callOpenAiCompatible(String userPrompt) {
		try {
			Map<String, Object> requestPayload = Map.of(
					"model", model,
					"messages", List.of(
							Map.of("role", "system", "content", SYSTEM_PROMPT),
							Map.of("role", "user", "content", userPrompt)
					),
					"temperature", 0.0,
					"max_tokens", 1200
			);
			byte[] bodyBytes = objectMapper.writeValueAsBytes(requestPayload);
			HttpRequest req = HttpRequest.newBuilder()
					.uri(URI.create(baseUrl + "/chat/completions"))
					.header("Content-Type", "application/json")
					.header("Authorization", "Bearer " + apiKey)
					.timeout(Duration.ofMillis(timeoutMs))
					.POST(HttpRequest.BodyPublishers.ofByteArray(bodyBytes))
					.build();

			HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
			if (resp.statusCode() == 200) {
				JsonNode root = objectMapper.readTree(resp.body());
				JsonNode choices = root.path("choices");
				if (choices.isArray() && !choices.isEmpty()) {
					return choices.get(0).path("message").path("content").asText("");
				}
			} else {
				log.warn("OpenAI/Groq writing grader model={} returned HTTP {}", model, resp.statusCode());
			}
		} catch (InterruptedException ie) {
			Thread.currentThread().interrupt();
		} catch (Exception ex) {
			log.warn("OpenAI/Groq writing grader error: {}", ex.getMessage());
		}
		return null;
	}

	/**
	 * Phân tích linh hoạt mảng JSON từ phản hồi LLM (hỗ trợ cả JSON thuần, bọc markdown fence hoặc object bọc mảng).
	 */
	Map<Long, WritingAiVerdict> parseVerdictsJson(String rawResponse) {
		if (rawResponse == null || rawResponse.isBlank()) {
			return Collections.emptyMap();
		}
		String cleaned = rawResponse.trim();
		if (cleaned.startsWith("```")) {
			cleaned = cleaned.replaceFirst("^```(?:json)?\\s*", "").replaceFirst("\\s*```$", "").trim();
		}
		int arrayStart = cleaned.indexOf('[');
		int arrayEnd = cleaned.lastIndexOf(']');
		if (arrayStart >= 0 && arrayEnd > arrayStart) {
			cleaned = cleaned.substring(arrayStart, arrayEnd + 1);
		}

		try {
			JsonNode root = objectMapper.readTree(cleaned);
			JsonNode arrayNode = root.isArray() ? root : root.path("results");
			if (!arrayNode.isArray()) {
				return Collections.emptyMap();
			}

			Map<Long, WritingAiVerdict> map = new LinkedHashMap<>();
			for (JsonNode item : arrayNode) {
				if (!item.hasNonNull("questionId")) continue;
				long qId = item.get("questionId").asLong(-1L);
				if (qId <= 0) continue;
				boolean accepted = item.path("accepted").asBoolean(false);
				String feedback = item.hasNonNull("feedback") ? item.get("feedback").asText("").trim() : null;
				if (feedback != null && feedback.isEmpty()) {
					feedback = null;
				}
				if (feedback != null && feedback.length() > MAX_FEEDBACK_LENGTH) {
					feedback = feedback.substring(0, MAX_FEEDBACK_LENGTH - 1) + "…";
				}
				map.put(qId, new WritingAiVerdict(accepted, feedback));
			}
			return map;
		} catch (Exception ex) {
			log.warn("Could not parse AI writing grading JSON response: {}", ex.getMessage());
			return Collections.emptyMap();
		}
	}
}

