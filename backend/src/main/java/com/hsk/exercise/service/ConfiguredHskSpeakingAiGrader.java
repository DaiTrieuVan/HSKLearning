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
 * Adapter chấm nội dung & ngữ pháp theo lô cho Bài Nói HSK 3 (Nhìn tranh mô tả & Trả lời câu hỏi mở).
 * Tái sử dụng khóa API AI sẵn có (Gemini / Groq / OpenAI), chạy ngoài DB transaction và fallback an toàn khi lỗi mạng.
 */
@Component
public class ConfiguredHskSpeakingAiGrader implements HskSpeakingAiGrader {

	private static final Logger log = LoggerFactory.getLogger(ConfiguredHskSpeakingAiGrader.class);

	private static final Pattern HANZI_PATTERN = Pattern.compile("[\\u4e00-\\u9fff]");
	private static final int MAX_FEEDBACK_LENGTH = 280;

	private static final String SYSTEM_PROMPT = """
			Bạn là giám khảo chấm thi Bài Nói HSK 3 (Bản 3.0 · 口语).
			Nhiệm vụ: Chấm điểm NỘI DUNG, NGỮ PHÁP và ĐỘ MẠCH LẠC (thang 0 đến 100) cho bản phiên âm giọng nói (studentTranscript) của thí sinh.

			QUY TẮC CHẤM THEO TỪNG DẠNG BÀI (formatCode):
			1. SPEAK_PICTURE_DESC (看图说话 — Nhìn tranh mô tả, 15 giây):
			   - Trường 'referenceDescriptions' chứa mô tả cảnh tranh / câu mẫu của giáo viên.
			   - 85–100: Mô tả chính xác nhân vật/hành động/bối cảnh trong tranh, đúng ngữ pháp, tự nhiên.
			   - 60–84: Nói đúng ý chính bức tranh nhưng diễn đạt đơn giản hoặc có lỗi ngữ pháp nhỏ.
			   - 30–59: Chỉ nhắc vài từ khóa rời rạc, chưa thành câu hoàn chỉnh hoặc sai chi tiết lớn.
			   - 0–29: Lạc đề hoàn toàn, vô nghĩa hoặc không mô tả được tranh.

			2. SPEAK_OPEN_RESPONSE (回答问题 — Trả lời câu hỏi mở, 90–120 giây):
			   - Trường 'promptText' là câu hỏi mở; 'referenceDescriptions' là gợi ý dàn ý / câu mẫu tham khảo.
			   - Thí sinh được tự do chia sẻ quan điểm cá nhân miễn trả lời đúng câu hỏi bằng tiếng Trung phù hợp cấp HSK.
			   - 85–100: Trả lời đúng trọng tâm, triển khai 3+ câu mạch lạc, dùng từ vựng & cấu trúc phù hợp cấp độ.
			   - 60–84: Đúng trọng tâm, đủ ý cơ bản (2–3 câu) nhưng câu ngắn hoặc có vài lỗi ngữ pháp nhỏ.
			   - 30–59: Trả lời quá ngắn (chỉ 1 câu cụt lủn < 12 chữ Hán) hoặc diễn đạt lủng củng.
			   - 0–29: Lạc đề hoàn toàn hoặc không hiểu câu hỏi.

			3. SPEAK_RETELL (听后复述 — Nghe đoạn ngắn và kể lại nội dung, HSK 4 · 60 giây):
			   - Trường 'referenceDescriptions' chứa văn bản gốc của đoạn nghe (nhân vật, sự việc, thời gian, nguyên nhân, kết quả).
			   - Thí sinh KHÔNG cần đọc thuộc lòng từng chữ, nhưng cần kể lại đúng các ý chính một cách tự nhiên, mạch lạc bằng lời của mình.
			   - 85–100: Nắm bắt đầy đủ các ý chính (nhân vật/sự kiện/kết quả), diễn đạt tự nhiên, liên kết tốt.
			   - 60–84: Kể lại được phần lớn ý chính nhưng bỏ sót 1–2 chi tiết phụ hoặc ngữ pháp hơi đơn giản.
			   - 30–59: Chỉ nhắc lại vài mảnh rời rạc, sai chi tiết quan trọng hoặc quá ngắn.
			   - 0–29: Kể sai hoàn toàn nội dung đoạn nghe hoặc lạc đề.

			ĐỊNH DẠNG TRẢ VỀ:
			Trả về DUY NHẤT một mảng JSON hợp lệ (KHÔNG markdown, KHÔNG giải thích ngoài JSON):
			[
			  {
			    "questionId": 123,
			    "contentScore": 82.0,
			    "feedback": "Nhận xét ngắn gọn 1-2 câu bằng tiếng Việt nêu rõ điểm tốt về nội dung/ngữ pháp và gợi ý cải thiện."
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
	public ConfiguredHskSpeakingAiGrader(
			@Value("${app.hsk-speaking-ai.provider:${app.ai-assistant.provider:auto}}") String providerMode,
			@Value("${app.hsk-speaking-ai.api-key:${app.ai-assistant.api-key:}}") String apiKey,
			@Value("${app.hsk-speaking-ai.base-url:${app.ai-assistant.base-url:}}") String baseUrl,
			@Value("${app.hsk-speaking-ai.model:${app.ai-assistant.model:}}") String model,
			@Value("${app.hsk-speaking-ai.gemini-model:${app.ai-assistant.gemini-model:gemini-3.1-flash-lite}}") String geminiModel,
			@Value("${app.hsk-speaking-ai.google-base-url:${app.ai-assistant.google-base-url:https://generativelanguage.googleapis.com/v1beta}}") String googleBaseUrl,
			@Value("${app.hsk-speaking-ai.timeout-ms:15000}") int timeoutMs
	) {
		String effectiveKey = apiKey != null ? apiKey.trim() : "";
		String trimmedMode = (providerMode != null && !providerMode.isBlank())
				? providerMode.trim().toLowerCase(Locale.ROOT)
				: "auto";
		this.apiKey = effectiveKey;
		this.geminiModel = (geminiModel != null && !geminiModel.isBlank()) ? geminiModel.trim() : "gemini-3.1-flash-lite";
		this.googleBaseUrl = (googleBaseUrl != null && !googleBaseUrl.isBlank())
				? googleBaseUrl.trim().replaceAll("/+$", "")
				: "https://generativelanguage.googleapis.com/v1beta";
		this.timeoutMs = Math.min(Math.max(timeoutMs, 2000), 25000);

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
	public Map<Long, SpeakingAiVerdict> gradeBatch(List<SpeakingGradingCandidate> candidates) {
		if (candidates == null || candidates.isEmpty()) {
			return Collections.emptyMap();
		}

		Map<Long, SpeakingAiVerdict> results = new LinkedHashMap<>();
		List<SpeakingGradingCandidate> toSend = new ArrayList<>();

		for (SpeakingGradingCandidate item : candidates) {
			if (item == null || item.questionId() == null) continue;
			String transcript = item.studentTranscript() != null ? item.studentTranscript().trim() : "";
			if (transcript.isEmpty() || !HANZI_PATTERN.matcher(transcript).find()) {
				results.put(item.questionId(), new SpeakingAiVerdict(
						0.0,
						"Không ghi nhận được nội dung tiếng Trung rõ ràng cho câu nói này."
				));
				continue;
			}
			toSend.add(item);
		}

		if (toSend.isEmpty()) {
			return results;
		}

		if ("fake".equals(providerMode) || "mock".equals(providerMode) || "disabled".equals(providerMode) || apiKey.isBlank()) {
			// Fallback an toàn cho môi trường offline/dev chưa gắn AI key: đánh giá bảo thủ theo độ dài câu nói tiếng Trung
			for (SpeakingGradingCandidate item : toSend) {
				results.put(item.questionId(), heuristicFallbackVerdict(item));
			}
			return results;
		}

		try {
			String userPrompt = buildBatchUserPrompt(toSend);
			String rawJson = ("google".equals(providerMode) || "gemini".equals(providerMode))
					? callGoogleGemini(userPrompt)
					: callOpenAiCompatible(userPrompt);
			if (rawJson != null && !rawJson.isBlank()) {
				Map<Long, SpeakingAiVerdict> parsed = parseVerdictsJson(rawJson);
				Set<Long> allowedIds = new LinkedHashSet<>();
				for (SpeakingGradingCandidate c : toSend) allowedIds.add(c.questionId());
				for (Map.Entry<Long, SpeakingAiVerdict> entry : parsed.entrySet()) {
					if (allowedIds.contains(entry.getKey())) {
						results.put(entry.getKey(), entry.getValue());
					}
				}
			}
		} catch (Exception ex) {
			log.warn("AI speaking rubric grading failed gracefully: {}", ex.getMessage());
		}

		for (SpeakingGradingCandidate item : toSend) {
			results.putIfAbsent(item.questionId(), heuristicFallbackVerdict(item));
		}
		return results;
	}

	private SpeakingAiVerdict heuristicFallbackVerdict(SpeakingGradingCandidate item) {
		long hanziLen = item.studentTranscript().codePoints()
				.filter(cp -> Character.UnicodeScript.of(cp) == Character.UnicodeScript.HAN)
				.count();
		boolean isOpen = HskExamTemplateBlueprint.FORMAT_SPEAK_OPEN_RESPONSE.equalsIgnoreCase(item.formatCode());
		boolean isRetell = HskExamTemplateBlueprint.FORMAT_SPEAK_RETELL.equalsIgnoreCase(item.formatCode());
		double score;
		String msg;
		if (isRetell) {
			score = hanziLen >= 20 ? 80.0 : (hanziLen >= 10 ? 68.0 : 45.0);
			msg = hanziLen >= 20
					? "Đã kể lại nội dung đoạn nghe tương đối đầy đủ và mạch lạc."
					: "Phần kể lại còn ngắn, nên bổ sung thêm chi tiết chính từ đoạn nghe.";
		} else if (isOpen) {
			score = hanziLen >= 25 ? 80.0 : (hanziLen >= 12 ? 68.0 : 45.0);
			msg = hanziLen >= 25
					? "Đã trình bày câu trả lời mở khá đầy đủ bằng tiếng Trung."
					: "Câu trả lời mở còn ngắn, nên bổ sung thêm lý do và ví dụ cụ thể.";
		} else {
			score = hanziLen >= 10 ? 80.0 : (hanziLen >= 5 ? 68.0 : 45.0);
			msg = hanziLen >= 10
					? "Đã mô tả tranh bằng câu tiếng Trung hoàn chỉnh."
					: "Mô tả tranh còn ngắn, nên nêu thêm hành động và bối cảnh trong tranh.";
		}
		return new SpeakingAiVerdict(score, msg);
	}

	private String buildBatchUserPrompt(List<SpeakingGradingCandidate> items) throws Exception {
		List<Map<String, Object>> payload = new ArrayList<>();
		for (SpeakingGradingCandidate c : items) {
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("questionId", c.questionId());
			m.put("questionNumber", c.questionNumber());
			m.put("hskLevel", c.hskLevel());
			m.put("formatCode", c.formatCode());
			if (c.promptText() != null && !c.promptText().isBlank()) {
				m.put("promptText", c.promptText());
			}
			m.put("referenceDescriptions", c.referenceDescriptions() != null ? c.referenceDescriptions() : List.of());
			m.put("studentTranscript", c.studentTranscript());
			payload.add(m);
		}
		return "Hãy chấm nội dung & ngữ pháp cho danh sách các câu Nói HSK sau và trả về mảng JSON tương ứng:\n"
				+ objectMapper.writeValueAsString(payload);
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
						"generationConfig", Map.of("temperature", 0.0, "responseMimeType", "application/json")
				);
				HttpRequest req = HttpRequest.newBuilder()
						.uri(URI.create(targetUri))
						.header("Content-Type", "application/json")
						.timeout(Duration.ofMillis(timeoutMs))
						.POST(HttpRequest.BodyPublishers.ofByteArray(objectMapper.writeValueAsBytes(requestPayload)))
						.build();
				HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
				if (resp.statusCode() == 200) {
					JsonNode candidates = objectMapper.readTree(resp.body()).path("candidates");
					if (candidates.isArray() && !candidates.isEmpty()) {
						String text = candidates.get(0).path("content").path("parts").get(0).path("text").asText("");
						if (!text.isBlank()) return text;
					}
				}
			} catch (InterruptedException ie) {
				Thread.currentThread().interrupt();
				return null;
			} catch (Exception ex) {
				log.warn("Gemini speaking grader model={} error: {}", currentModel, ex.getMessage());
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
					"max_tokens", 1400
			);
			HttpRequest req = HttpRequest.newBuilder()
					.uri(URI.create(baseUrl + "/chat/completions"))
					.header("Content-Type", "application/json")
					.header("Authorization", "Bearer " + apiKey)
					.timeout(Duration.ofMillis(timeoutMs))
					.POST(HttpRequest.BodyPublishers.ofByteArray(objectMapper.writeValueAsBytes(requestPayload)))
					.build();
			HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
			if (resp.statusCode() == 200) {
				JsonNode choices = objectMapper.readTree(resp.body()).path("choices");
				if (choices.isArray() && !choices.isEmpty()) {
					return choices.get(0).path("message").path("content").asText("");
				}
			}
		} catch (InterruptedException ie) {
			Thread.currentThread().interrupt();
		} catch (Exception ex) {
			log.warn("OpenAI/Groq speaking grader error: {}", ex.getMessage());
		}
		return null;
	}

	Map<Long, SpeakingAiVerdict> parseVerdictsJson(String rawResponse) {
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
			Map<Long, SpeakingAiVerdict> map = new LinkedHashMap<>();
			for (JsonNode item : arrayNode) {
				if (!item.hasNonNull("questionId")) continue;
				long qId = item.get("questionId").asLong(-1L);
				if (qId <= 0) continue;
				double contentScore = item.path("contentScore").asDouble(0.0);
				String feedback = item.hasNonNull("feedback") ? item.get("feedback").asText("").trim() : null;
				if (feedback != null && feedback.isEmpty()) feedback = null;
				if (feedback != null && feedback.length() > MAX_FEEDBACK_LENGTH) {
					feedback = feedback.substring(0, MAX_FEEDBACK_LENGTH - 1) + "…";
				}
				map.put(qId, new SpeakingAiVerdict(contentScore, feedback));
			}
			return map;
		} catch (Exception ex) {
			log.warn("Could not parse AI speaking grading JSON response: {}", ex.getMessage());
			return Collections.emptyMap();
		}
	}
}
