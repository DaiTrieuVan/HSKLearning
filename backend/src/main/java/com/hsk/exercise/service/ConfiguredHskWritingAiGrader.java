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
	private static final Pattern HANZI_SEGMENT_PATTERN = Pattern.compile("[\\u4e00-\\u9fff]+");
	private static final Pattern QUOTED_HANZI_PATTERN = Pattern.compile("[「“\"『]([^」”\"』]+)[」”\"』]");
	private static final int MAX_STUDENT_ANSWER_LENGTH = 80;
	private static final int MAX_SENTENCE_ANSWER_LENGTH = 200;
	private static final int MAX_ESSAY_ANSWER_LENGTH = 1200;
	private static final int MIN_ESSAY_HANZI_GUARD = 10;
	private static final int MAX_FEEDBACK_LENGTH = 320;

	private static final String SYSTEM_PROMPT = """
			Bạn là giám khảo chấm thi chứng chỉ tiếng Trung HSK chuẩn 3.0.
			Nhiệm vụ: Đánh giá câu trả lời chữ Hán của thí sinh cho các câu hỏi Viết HSK (điền từ/chữ Hán, đặt câu với từ cho sẵn, nhìn tranh đặt câu, và viết đoạn văn ngắn).

			QUY TẮC CHẤM THEO TỪNG DẠNG BÀI (formatCode):
			A. Dạng điền chữ Hán (WRITE_HANZI_FILL, WRITE_HANZI_CONTEXT):
			1. Kiểm tra ràng buộc Pinyin tại chỗ trống:
			   - Nếu tại chính vị trí chỗ trống trong câu chữ Hán hoặc dòng Pinyin có ghi phiên âm cụ thể bắt buộc cho từ bị khuyết (ví dụ: 咱们一会儿（dǎ）车回家吧。), thì chữ Hán thí sinh điền BẮT BUỘC phải đọc đúng phiên âm đó VÀ đúng nghĩa trong câu. Nếu khác phiên âm hoặc đồng âm khác nghĩa -> accepted = false, scoreRatio = 0.0.
			2. Ngữ cảnh mở (không có Pinyin cụ thể tại chỗ trống):
			   - Nếu thí sinh điền từ/cụm chữ Hán giản thể KHÁC đáp án mẫu nhưng ĐÚNG ngữ pháp, ĐÚNG kết hợp từ (collocation), tự nhiên và hợp lý -> accepted = true, scoreRatio = 1.0.
			3. Các trường hợp sai (không phải chữ Hán hợp lệ, trùng lặp vô nghĩa "...还是...", sai ngữ pháp/collocation) -> accepted = false, scoreRatio = 0.0.

			B. Dạng đặt câu với từ cho sẵn (WRITE_SENTENCE_MAKE — chấm điểm thành phần theo rubric HSK 3):
			- Trường 'content' chứa từ/cấu trúc cho sẵn (VD: 决定 hoặc 虽然……但是……), 'referenceAnswers' là câu mẫu tham khảo.
			- Thí sinh được phép tự do đặt bất kỳ câu tiếng Trung giản thể nào miễn là dùng đúng từ cho sẵn!
			- Thang điểm thành phần 'scoreRatio' từ 0.0 đến 1.0:
			  * 1.0 (accepted = true): Dùng đúng từ cho sẵn (đúng nghĩa & từ loại), ngữ pháp chuẩn, câu hoàn chỉnh tự nhiên, chữ Hán chính xác.
			  * 0.7 đến 0.9 (accepted = true): Dùng đúng từ cho sẵn và truyền đạt rõ ý, chỉ có lỗi nhỏ về dấu câu, trợ từ hoặc diễn đạt hơi cứng.
			  * 0.4 đến 0.6 (accepted = true nếu >= 0.6, ngược lại false): Có dùng từ cho sẵn nhưng sai ngữ pháp khá rõ, thiếu thành phần câu hoặc gượng gạo.
			  * 0.0 đến 0.3 (accepted = false): Dùng sai hoàn toàn nghĩa/từ loại của từ cho sẵn, chưa thành câu hoàn chỉnh, hoặc vô nghĩa.

			C. Dạng nhìn tranh dùng từ cho sẵn đặt câu (WRITE_PICTURE_SENTENCE — chấm điểm thành phần HSK 4):
			- Trường 'content' chứa từ/cấu trúc cho sẵn; 'referenceAnswers' mô tả nội dung/ngữ cảnh chính của bức tranh.
			- Đánh giá đồng thời 3 tiêu chí: (1) dùng chính xác từ cho sẵn, (2) phù hợp bối cảnh bức tranh trong 'referenceAnswers', (3) ngữ pháp HSK 4 tự nhiên.
			- 0.85–1.0 (accepted = true): Dùng đúng từ cho sẵn, sát cảnh tranh, câu mượt tự nhiên.
			- 0.60–0.84 (accepted = true): Đúng từ & cơ bản khớp cảnh tranh, có lỗi nhỏ ngữ pháp/từ vựng.
			- 0.30–0.59 (accepted = false): Dùng đúng từ nhưng lạc bối cảnh bức tranh hoặc lỗi ngữ pháp nặng.
			- 0.0–0.29 (accepted = false): Dùng sai hoàn toàn từ cho sẵn hoặc vô nghĩa.

			D. Dạng viết đoạn văn ngắn (WRITE_SHORT_ESSAY — chấm điểm thành phần 4 tiêu chí HSK 4):
			- Trường 'content' là đề bài luận; 'minChars' là số chữ Hán tối thiểu (thường 80 chữ); 'studentHanziCount' là số chữ Hán thực tế của bài viết; 'referenceAnswers' là dàn ý/bài mẫu tham khảo.
			- Chấm theo 4 tiêu chí (Đúng đề & đủ ý · Ngữ pháp & câu phức HSK 4 · Từ vựng & liên kết mạch lạc · Độ dài đạt yêu cầu minChars):
			  * 0.85–1.0 (accepted = true): Đạt đủ >= minChars chữ Hán, bám sát chủ đề, bố cục mở–thân–kết rõ ràng, dùng câu phức tự nhiên, rất ít lỗi.
			  * 0.65–0.84 (accepted = true): Đạt hoặc tiệm cận minChars, đủ ý chính, vài lỗi ngữ pháp/dùng từ nhỏ không ảnh hưởng hiểu nghĩa.
			  * 0.40–0.64 (accepted = true nếu >= 0.60): Thiếu chữ Hán đáng kể (50–75% minChars) hoặc diễn đạt lặp/lỗi ngữ pháp rõ nhưng vẫn đúng chủ đề.
			  * 0.0–0.39 (accepted = false): Quá ngắn (< 50% minChars), lạc đề hoàn toàn hoặc không thành đoạn văn có nghĩa.

			ĐỊNH DẠNG TRẢ VỀ:
			Trả về DUY NHẤT một mảng JSON hợp lệ (KHÔNG markdown, KHÔNG giải thích ngoài JSON):
			[
			  {
			    "questionId": 123,
			    "accepted": true,
			    "scoreRatio": 0.85,
			    "feedback": "Nhận xét ngắn gọn 1-2 câu bằng tiếng Việt nêu rõ điểm tốt và lỗi cần cải thiện."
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

		// Tiền lọc tất định: chặn câu trả lời không có chữ Hán, quá dài, hoặc câu đặt câu thiếu từ cho sẵn
		for (WritingGradingCandidate item : candidates) {
			if (item == null || item.questionId() == null) continue;
			String ans = item.studentAnswer() != null ? item.studentAnswer().trim() : "";
			if (ans.isEmpty()) continue;

			boolean isSentenceMake = HskExamTemplateBlueprint.isSentenceWritingFormat(item.formatCode());
			boolean isEssay = HskExamTemplateBlueprint.isEssayWritingFormat(item.formatCode());
			if (!HANZI_PATTERN.matcher(ans).find()) {
				results.put(item.questionId(), new WritingAiVerdict(
						false,
						0.0,
						isEssay
								? "Bài thi yêu cầu viết đoạn văn bằng chữ Hán giản thể, không nhập Pinyin hay chữ Latin."
								: isSentenceMake
									? "Bài thi yêu cầu đặt câu bằng chữ Hán giản thể, không nhập Pinyin hay chữ Latin."
									: "Bài thi yêu cầu điền chữ Hán giản thể, không nhập phiên âm Pinyin hay chữ Latin."
				));
				continue;
			}
			int maxLen = isEssay
					? MAX_ESSAY_ANSWER_LENGTH
					: (isSentenceMake ? MAX_SENTENCE_ANSWER_LENGTH : MAX_STUDENT_ANSWER_LENGTH);
			if (ans.length() > maxLen) {
				results.put(item.questionId(), new WritingAiVerdict(
						false,
						0.0,
						isEssay
								? "Đoạn văn quá dài (tối đa 1200 ký tự cho bài viết ngắn HSK 4)."
								: isSentenceMake
									? "Câu viết quá dài (tối đa 200 ký tự cho một câu HSK)."
									: "Nội dung điền quá dài so với một chỗ trống trong câu HSK."
				));
				continue;
			}
			if (isEssay) {
				int hanziCount = countHanzi(ans);
				int requiredMin = (item.minChars() != null && item.minChars() > 0) ? item.minChars() : 80;
				if (hanziCount < MIN_ESSAY_HANZI_GUARD) {
					results.put(item.questionId(), new WritingAiVerdict(
							false,
							0.0,
							"Đoạn văn quá ngắn (" + hanziCount + " chữ Hán), bài thi yêu cầu tối thiểu " + requiredMin + " chữ Hán."
					));
					continue;
				}
			}
			if (isSentenceMake) {
				List<String> requiredTokens = extractRequiredTargetWords(item.content());
				if (!requiredTokens.isEmpty()) {
					List<String> missing = new ArrayList<>();
					int totalRequiredLen = 0;
					for (String tok : requiredTokens) {
						totalRequiredLen += tok.length();
						if (!ans.contains(tok)) {
							missing.add(tok);
						}
					}
					if (!missing.isEmpty()) {
						results.put(item.questionId(), new WritingAiVerdict(
								false,
								0.0,
								"Câu của bạn chưa sử dụng từ cho sẵn: " + String.join(" / ", missing) + "."
						));
						continue;
					}
					String hanziOnlyAns = ans.replaceAll("[^\\u4e00-\\u9fff]", "");
					if (hanziOnlyAns.length() <= totalRequiredLen + 1) {
						results.put(item.questionId(), new WritingAiVerdict(
								false,
								0.0,
								"Vui lòng đặt một câu hoàn chỉnh với từ cho sẵn thay vì chỉ lặp lại từ khóa."
						));
						continue;
					}
				}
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
			if (HskExamTemplateBlueprint.isEssayWritingFormat(c.formatCode())) {
				int requiredMin = (c.minChars() != null && c.minChars() > 0) ? c.minChars() : 80;
				m.put("minChars", requiredMin);
				m.put("studentHanziCount", countHanzi(c.studentAnswer()));
			}
			m.put("referenceAnswers", c.referenceAnswers() != null ? c.referenceAnswers() : List.of());
			m.put("studentAnswer", c.studentAnswer());
			payloadItems.add(m);
		}
		return "Hãy chấm danh sách các câu Viết HSK sau và trả về mảng JSON tương ứng:\n"
				+ objectMapper.writeValueAsString(payloadItems);
	}

	static int countHanzi(String text) {
		if (text == null || text.isEmpty()) return 0;
		int count = 0;
		for (int i = 0; i < text.length(); i++) {
			char ch = text.charAt(i);
			if (ch >= '\u4e00' && ch <= '\u9fff') {
				count++;
			}
		}
		return count;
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
				boolean hasRatio = item.hasNonNull("scoreRatio") && item.get("scoreRatio").isNumber();
				boolean accepted = item.path("accepted").asBoolean(false);
				double scoreRatio = hasRatio
						? Math.max(0.0, Math.min(1.0, item.get("scoreRatio").asDouble(accepted ? 1.0 : 0.0)))
						: (accepted ? 1.0 : 0.0);
				if (hasRatio && !item.hasNonNull("accepted")) {
					accepted = scoreRatio >= 0.6;
				}
				String feedback = item.hasNonNull("feedback") ? item.get("feedback").asText("").trim() : null;
				if (feedback != null && feedback.isEmpty()) {
					feedback = null;
				}
				if (feedback != null && feedback.length() > MAX_FEEDBACK_LENGTH) {
					feedback = feedback.substring(0, MAX_FEEDBACK_LENGTH - 1) + "…";
				}
				map.put(qId, new WritingAiVerdict(accepted, scoreRatio, feedback));
			}
			return map;
		} catch (Exception ex) {
			log.warn("Could not parse AI writing grading JSON response: {}", ex.getMessage());
			return Collections.emptyMap();
		}
	}

	/**
	 * Trích xuất các từ/cụm chữ Hán bắt buộc phải xuất hiện trong câu đặt (WRITE_SENTENCE_MAKE).
	 * Hỗ trợ cả định dạng ghi trực tiếp từ (VD: "决定", "虽然……但是……") lẫn đề có trích dẫn (VD: "用「决定」造句").
	 */
	List<String> extractRequiredTargetWords(String promptContent) {
		if (promptContent == null || promptContent.isBlank()) {
			return List.of();
		}
		String trimmed = promptContent.trim();
		List<String> extracted = new ArrayList<>();

		// 1. Ưu tiên trích các cụm chữ Hán nằm trong dấu ngoặc trích dẫn (「...」, “...”, "...")
		var quotedMatcher = QUOTED_HANZI_PATTERN.matcher(trimmed);
		while (quotedMatcher.find()) {
			String inside = quotedMatcher.group(1);
			var segMatcher = HANZI_SEGMENT_PATTERN.matcher(inside);
			while (segMatcher.find()) {
				extracted.add(segMatcher.group());
			}
		}
		if (!extracted.isEmpty()) {
			return extracted;
		}

		// 2. Nếu nội dung ngắn kiểu trực tiếp từ/cấu trúc (<= 24 ký tự, VD: "决定" hoặc "虽然……但是……")
		if (trimmed.length() <= 24) {
			var segMatcher = HANZI_SEGMENT_PATTERN.matcher(trimmed);
			while (segMatcher.find()) {
				extracted.add(segMatcher.group());
			}
		}
		return extracted;
	}
}

