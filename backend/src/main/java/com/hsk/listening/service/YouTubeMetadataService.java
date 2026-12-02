package com.hsk.listening.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hsk.aiassistant.port.AssistantAnswerResult;
import com.hsk.aiassistant.port.LearningAssistantProvider;
import com.hsk.common.api.ApiErrorCode;
import com.hsk.common.api.ApiException;
import com.hsk.listening.dto.CreateListeningVideoRequest.CueInput;
import com.hsk.listening.dto.PreviewYouTubeResponse;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Xử lý trích xuất YouTube Video ID, lấy metadata oEmbed, phân tích phụ đề SRT/VTT
 * và bổ sung Pinyin + bản dịch tiếng Việt bằng AI.
 *
 * <p>Toàn bộ các lời gọi mạng (YouTube oEmbed, AI Provider) nằm tách biệt hoàn toàn
 * khỏi transaction cơ sở dữ liệu để tránh giữ connection pool.
 */
@Service
public class YouTubeMetadataService {

	private static final Logger log = LoggerFactory.getLogger(YouTubeMetadataService.class);

	private static final Pattern RAW_ID_PATTERN = Pattern.compile("^[a-zA-Z0-9_-]{11}$");
	private static final Pattern URL_ID_PATTERN = Pattern.compile(
			"(?:youtube\\.com/(?:watch\\?(?:.*&)?v=|embed/|shorts/|live/)|youtu\\.be/)([a-zA-Z0-9_-]{11})"
	);
	private static final Pattern TIMECODE_LINE_PATTERN = Pattern.compile(
			"^(?:(\\d{1,2}):)?(\\d{1,2}):(\\d{2})[.,](\\d{1,3})\\s*-->\\s*(?:(\\d{1,2}):)?(\\d{1,2}):(\\d{2})[.,](\\d{1,3}).*$"
	);

	private final LearningAssistantProvider aiProvider;
	private final HttpClient httpClient;
	private final ObjectMapper objectMapper;

	public YouTubeMetadataService(LearningAssistantProvider aiProvider) {
		this.aiProvider = aiProvider;
		this.httpClient = HttpClient.newBuilder()
				.connectTimeout(Duration.ofSeconds(5))
				.build();
		this.objectMapper = new ObjectMapper();
	}

	/**
	 * Trích xuất mã 11 ký tự của video YouTube từ URL đầy đủ, link rút gọn youtu.be, shorts, embed hoặc mã thô.
	 */
	public String extractVideoId(String urlOrId) {
		if (urlOrId == null || urlOrId.isBlank()) {
			throw new ApiException(ApiErrorCode.VALIDATION_FAILED, "youtubeUrl", "Vui lòng nhập đường dẫn video YouTube hợp lệ");
		}
		String trimmed = urlOrId.trim();
		if (RAW_ID_PATTERN.matcher(trimmed).matches()) {
			return trimmed;
		}
		Matcher matcher = URL_ID_PATTERN.matcher(trimmed);
		if (matcher.find()) {
			return matcher.group(1);
		}
		throw new ApiException(
				ApiErrorCode.VALIDATION_FAILED,
				"youtubeUrl",
				"Đường dẫn YouTube không hợp lệ (ví dụ: https://www.youtube.com/watch?v=dQw4w9WgXcQ)"
		);
	}

	public String buildDefaultThumbnailUrl(String videoId) {
		return "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg";
	}

	/**
	 * Gọi YouTube oEmbed (miễn phí, không cần API key) để lấy sẵn tiêu đề và thumbnail.
	 */
	public PreviewYouTubeResponse previewYouTube(String youtubeUrl) {
		String videoId = extractVideoId(youtubeUrl);
		String fallbackThumbnail = buildDefaultThumbnailUrl(videoId);

		try {
			String watchUrl = "https://www.youtube.com/watch?v=" + videoId;
			String oembedUrl = "https://www.youtube.com/oembed?url="
					+ URLEncoder.encode(watchUrl, StandardCharsets.UTF_8)
					+ "&format=json";

			HttpRequest req = HttpRequest.newBuilder()
					.uri(URI.create(oembedUrl))
					.timeout(Duration.ofSeconds(5))
					.header("Accept", "application/json")
					.GET()
					.build();

			HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
			if (resp.statusCode() == 200) {
				JsonNode root = objectMapper.readTree(resp.body());
				String title = root.path("title").asText("").trim();
				String thumb = root.path("thumbnail_url").asText(fallbackThumbnail).trim();
				String author = root.path("author_name").asText("").trim();
				return new PreviewYouTubeResponse(
						videoId,
						title.isBlank() ? "Bài luyện nghe YouTube (" + videoId + ")" : title,
						thumb.isBlank() ? fallbackThumbnail : thumb,
						author
				);
			}
		} catch (Exception ex) {
			log.debug("Không thể gọi YouTube oEmbed cho videoId={}: {}", videoId, ex.getMessage());
		}

		return new PreviewYouTubeResponse(
				videoId,
				"Bài luyện nghe YouTube (" + videoId + ")",
				fallbackThumbnail,
				""
		);
	}

	/**
	 * Phân tích văn bản phụ đề chuẩn .SRT hoặc .VTT thành danh sách các câu có mốc thời gian (ms).
	 */
	public List<CueInput> parseSrtOrVtt(String rawText) {
		if (rawText == null || rawText.isBlank()) {
			return List.of();
		}

		String normalized = rawText.replace("\uFEFF", "").replace("\r\n", "\n").replace('\r', '\n');
		String[] lines = normalized.split("\n");
		List<CueInput> cues = new ArrayList<>();

		int i = 0;
		while (i < lines.length && cues.size() < 200) {
			String line = lines[i].trim();
			Matcher matcher = TIMECODE_LINE_PATTERN.matcher(line);
			if (!matcher.matches()) {
				i++;
				continue;
			}

			int startMs = toMillis(matcher.group(1), matcher.group(2), matcher.group(3), matcher.group(4));
			int endMs = toMillis(matcher.group(5), matcher.group(6), matcher.group(7), matcher.group(8));
			if (endMs <= startMs) {
				endMs = startMs + 2000;
			}

			i++;
			StringBuilder textBuilder = new StringBuilder();
			while (i < lines.length && !lines[i].trim().isEmpty()) {
				String contentLine = lines[i].trim().replaceAll("<[^>]+>", "");
				if (!contentLine.isBlank()) {
					if (!textBuilder.isEmpty()) {
						textBuilder.append(' ');
					}
					textBuilder.append(contentLine);
				}
				i++;
			}

			String text = textBuilder.toString().trim();
			if (!text.isEmpty()) {
				cues.add(new CueInput(startMs, endMs, text, "", ""));
			}
		}

		return cues;
	}

	/**
	 * Dùng AI Provider (Gemini/Groq/OpenAI) tự động bổ sung Pinyin (có dấu thanh điệu) và Nghĩa tiếng Việt
	 * cho các câu còn thiếu thông tin theo từng lô 25 câu (tối đa 150 câu).
	 * Nếu AI không khả dụng vẫn trả về danh sách gốc an toàn.
	 */
	public EnrichResult enrichCuesWithAi(List<CueInput> inputCues) {
		if (inputCues == null || inputCues.isEmpty()) {
			return new EnrichResult(List.of(), false);
		}

		int maxTotal = Math.min(inputCues.size(), 150);
		List<Integer> missingIndices = new ArrayList<>();
		for (int i = 0; i < maxTotal; i++) {
			CueInput cue = inputCues.get(i);
			boolean missingPinyin = cue.pinyin() == null || cue.pinyin().isBlank();
			boolean missingTranslation = cue.translationVi() == null || cue.translationVi().isBlank();
			if (missingPinyin || missingTranslation) {
				missingIndices.add(i);
			}
		}

		if (missingIndices.isEmpty()) {
			return new EnrichResult(inputCues, false);
		}

		List<CueInput> enriched = new ArrayList<>(inputCues);
		boolean updatedAny = false;
		String systemPrompt = "Bạn là chuyên gia ngôn ngữ tiếng Trung HSK. Chỉ trả về duy nhất JSON array hợp lệ với các khóa index, pinyin, translationVi.";

		int chunkSize = 25;
		for (int start = 0; start < missingIndices.size(); start += chunkSize) {
			List<Integer> chunk = missingIndices.subList(start, Math.min(start + chunkSize, missingIndices.size()));
			StringBuilder userPrompt = new StringBuilder();
			userPrompt.append("Hãy chuyển đổi từng câu tiếng Trung sau sang Pinyin có dấu thanh điệu chuẩn và dịch nghĩa tiếng Việt tự nhiên.\n");
			userPrompt.append("Trả về ĐÚNG 1 mảng JSON hợp lệ (không thêm markdown, không giải thích ngoài JSON), gồm các object có trường: index, pinyin, translationVi.\n\n");

			for (Integer idx : chunk) {
				userPrompt.append(idx).append(". ").append(enriched.get(idx).hanzi()).append('\n');
			}

			try {
				AssistantAnswerResult answerResult = aiProvider.answer(systemPrompt, userPrompt.toString());
				if (answerResult == null || answerResult.answer() == null || answerResult.answer().isBlank()) {
					continue;
				}

				String raw = answerResult.answer().trim();
				int startIdx = raw.indexOf('[');
				int endIdx = raw.lastIndexOf(']');
				if (startIdx < 0 || endIdx <= startIdx) {
					continue;
				}

				JsonNode arr = objectMapper.readTree(raw.substring(startIdx, endIdx + 1));
				if (!arr.isArray()) {
					continue;
				}

				for (JsonNode item : arr) {
					int idx = item.path("index").asInt(-1);
					if (idx < 0 || idx >= enriched.size()) continue;
					CueInput orig = enriched.get(idx);
					String aiPinyin = item.path("pinyin").asText("").trim();
					String aiVi = item.path("translationVi").asText("").trim();
					String finalPinyin = (orig.pinyin() != null && !orig.pinyin().isBlank()) ? orig.pinyin() : aiPinyin;
					String finalVi = (orig.translationVi() != null && !orig.translationVi().isBlank()) ? orig.translationVi() : aiVi;
					if (!finalPinyin.equals(orig.pinyin()) || !finalVi.equals(orig.translationVi())) {
						enriched.set(idx, new CueInput(orig.startMs(), orig.endMs(), orig.hanzi(), finalPinyin, finalVi));
						updatedAny = true;
					}
				}
			} catch (Exception ex) {
				log.warn("Không thể dùng AI sinh Pinyin/dịch cho lô lời thoại bắt đầu tại {}: {}", start, ex.getMessage());
			}
		}

		return new EnrichResult(enriched, updatedAny);
	}

	private int toMillis(String hoursStr, String minutesStr, String secondsStr, String millisStr) {
		int hours = (hoursStr != null && !hoursStr.isBlank()) ? Integer.parseInt(hoursStr) : 0;
		int minutes = Integer.parseInt(minutesStr);
		int seconds = Integer.parseInt(secondsStr);
		String paddedMs = millisStr;
		while (paddedMs.length() < 3) {
			paddedMs = paddedMs + "0";
		}
		int millis = Integer.parseInt(paddedMs.substring(0, 3));
		return ((hours * 3600) + (minutes * 60) + seconds) * 1000 + millis;
	}

	public record EnrichResult(List<CueInput> cues, boolean aiEnriched) {}
}

