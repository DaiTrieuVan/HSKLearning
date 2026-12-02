package com.hsk.listening.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hsk.common.api.ApiErrorCode;
import com.hsk.common.api.ApiException;
import com.hsk.listening.dto.CreateListeningVideoRequest.CueInput;
import com.hsk.listening.dto.ExtractCuesResponse;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Dịch vụ tự động bóc tách lời thoại & mốc thời gian cho Kho Luyện Nghe:
 * 1) Tầng 1: Trích xuất trực tiếp phụ đề (CC / Auto-Caption) từ YouTube InnerTube & TimedText.
 * 2) Tầng 2: Nhận diện giọng nói từ file Audio/Video qua AI Speech-to-Text
 *    (Groq Whisper LPU, OpenAI Whisper, hoặc Google Gemini Multimodal Audio).
 *
 * <p>Mọi lời gọi HTTP bên ngoài đều chạy hoàn toàn ngoài transaction CSDL để tránh giữ connection pool.
 */
@Service
public class ListeningAutoExtractService {

	private static final Logger log = LoggerFactory.getLogger(ListeningAutoExtractService.class);

	public static final long MAX_AUDIO_SIZE_BYTES = 25L * 1024L * 1024L;
	private static final long MAX_GEMINI_INLINE_BYTES = 18L * 1024L * 1024L;
	private static final int MAX_CUES = 200;

	private static final Set<String> ALLOWED_AUDIO_EXTENSIONS = Set.of(
			"mp3", "m4a", "wav", "webm", "ogg", "mp4", "mpeg", "mpga", "flac", "aac"
	);

	private static final Pattern XML_TEXT_TAG_PATTERN = Pattern.compile(
			"<text\\b([^>]*)>(.*?)</text>", Pattern.DOTALL | Pattern.CASE_INSENSITIVE
	);
	private static final Pattern XML_P_TAG_PATTERN = Pattern.compile(
			"<p\\b([^>]*)>(.*?)</p>", Pattern.DOTALL | Pattern.CASE_INSENSITIVE
	);
	private static final Pattern XML_ATTR_PATTERN = Pattern.compile(
			"([a-zA-Z0-9_:-]+)\\s*=\\s*\"([^\"]*)\""
	);
	private static final Pattern NUMERIC_ENTITY_PATTERN = Pattern.compile("&#(x?)([0-9a-fA-F]+);");
	private static final Pattern NOISE_ONLY_PATTERN = Pattern.compile(
			"^[\\s\\[\\]()（）【】♪♫🎵🎶音乐MusicmusicApplauseapplause\\-—_.,。，!！?？]+$"
	);

	private final YouTubeMetadataService youtubeMetadataService;
	private final String speechApiKey;
	private final String assistantApiKey;
	private final String speechBaseUrl;
	private final String speechModel;
	private final String geminiModel;
	private final String googleBaseUrl;
	private final HttpClient httpClient;
	private final ObjectMapper objectMapper;

	@Autowired
	public ListeningAutoExtractService(
			YouTubeMetadataService youtubeMetadataService,
			@Value("${app.pronunciation.api-key:}") String speechApiKey,
			@Value("${app.ai-assistant.api-key:}") String assistantApiKey,
			@Value("${app.pronunciation.base-url:}") String speechBaseUrl,
			@Value("${app.pronunciation.model:}") String speechModel,
			@Value("${app.pronunciation.gemini-model:gemini-3.1-flash-lite}") String geminiModel,
			@Value("${app.pronunciation.google-base-url:https://generativelanguage.googleapis.com/v1beta}") String googleBaseUrl
	) {
		this.youtubeMetadataService = youtubeMetadataService;
		this.speechApiKey = speechApiKey != null ? speechApiKey.trim() : "";
		this.assistantApiKey = assistantApiKey != null ? assistantApiKey.trim() : "";
		this.speechBaseUrl = speechBaseUrl != null ? speechBaseUrl.trim().replaceAll("/+$", "") : "";
		this.speechModel = speechModel != null ? speechModel.trim() : "";
		this.geminiModel = (geminiModel != null && !geminiModel.isBlank()) ? geminiModel.trim() : "gemini-3.1-flash-lite";
		this.googleBaseUrl = (googleBaseUrl != null && !googleBaseUrl.isBlank())
				? googleBaseUrl.trim().replaceAll("/+$", "")
				: "https://generativelanguage.googleapis.com/v1beta";
		this.httpClient = HttpClient.newBuilder()
				.connectTimeout(Duration.ofSeconds(10))
				.followRedirects(HttpClient.Redirect.NORMAL)
				.build();
		this.objectMapper = new ObjectMapper();
	}

	/**
	 * Tự động trích xuất phụ đề (CC / Auto-Caption) từ URL YouTube kèm mốc thời gian.
	 */
	public ExtractCuesResponse extractFromYouTube(String youtubeUrl, String preferredLang, boolean enrichWithAi) {
		String videoId = youtubeMetadataService.extractVideoId(youtubeUrl);
		String targetLang = (preferredLang != null && !preferredLang.isBlank()) ? preferredLang.trim() : "zh";

		CaptionDiscovery discovery = discoverYouTubeCaptionTracks(videoId);
		if (discovery.tracks().isEmpty()) {
			throw new ApiException(
					ApiErrorCode.VALIDATION_FAILED,
					"youtubeUrl",
					"Video YouTube này chưa có phụ đề CC/phụ đề tự động hoặc YouTube đang hạn chế truy cập từ máy chủ. Bạn hãy chuyển sang tab 'Bóc tách từ Audio AI' (tải file MP3/M4A) hoặc dán file .SRT nhé!"
			);
		}

		CaptionTrack selected = selectBestCaptionTrack(discovery.tracks(), targetLang);
		List<CueInput> rawCues = downloadAndParseCaptionTrack(selected.baseUrl());
		if (rawCues.isEmpty()) {
			throw new ApiException(
					ApiErrorCode.VALIDATION_FAILED,
					"youtubeUrl",
					"Đã tìm thấy kênh phụ đề nhưng không tải được nội dung câu thoại từ YouTube. Vui lòng dùng tab 'Bóc tách từ Audio AI' hoặc tải lên file .SRT."
			);
		}

		List<CueInput> mergedCues = mergeShortSegments(rawCues);
		boolean aiEnriched = false;
		if (enrichWithAi) {
			YouTubeMetadataService.EnrichResult enriched = youtubeMetadataService.enrichCuesWithAi(mergedCues);
			mergedCues = enriched.cues();
			aiEnriched = enriched.aiEnriched();
		}

		Integer durationSeconds = discovery.durationSeconds();
		if (durationSeconds == null || durationSeconds <= 0) {
			int maxEndMs = mergedCues.stream().mapToInt(CueInput::endMs).max().orElse(0);
			durationSeconds = Math.max(1, (int) Math.ceil(maxEndMs / 1000.0));
		}

		String source = selected.isAsr() ? "YOUTUBE_AUTO" : "YOUTUBE_MANUAL";
		String warning = null;
		if (!isChineseLang(selected.languageCode())) {
			warning = "Video không có phụ đề tiếng Trung, hệ thống đã lấy tạm kênh phụ đề ngôn ngữ '"
					+ selected.languageCode() + "'. Bạn có thể chỉnh sửa trực tiếp hoặc dùng tab Bóc tách Audio AI.";
		} else if (selected.isAsr()) {
			warning = "Đây là phụ đề nhận diện tự động từ YouTube, bạn nên rà soát nhanh dấu câu & mốc thời gian trước khi lưu.";
		}

		log.info("Trích xuất phụ đề YouTube thành công: videoId={}, lang={}, source={}, cues={}, aiEnriched={}",
				videoId, selected.languageCode(), source, mergedCues.size(), aiEnriched);

		return new ExtractCuesResponse(mergedCues, source, selected.languageCode(), aiEnriched, durationSeconds, warning);
	}

	/**
	 * Bóc tách tự động lời thoại + mốc thời gian từ file Audio/Video bằng Groq Whisper, OpenAI Whisper hoặc Gemini Audio.
	 */
	public ExtractCuesResponse transcribeAudio(byte[] audioBytes, String fileName, String contentType, boolean enrichWithAi) {
		if (audioBytes == null || audioBytes.length == 0) {
			throw new ApiException(ApiErrorCode.VALIDATION_FAILED, "file", "Vui lòng chọn tệp âm thanh hoặc video hợp lệ");
		}
		if (audioBytes.length > MAX_AUDIO_SIZE_BYTES) {
			throw new ApiException(ApiErrorCode.VALIDATION_FAILED, "file", "Kích thước tệp audio tối đa là 25MB");
		}

		String safeFileName = (fileName != null && !fileName.isBlank()) ? fileName.trim() : "audio.mp3";
		String ext = extractExtension(safeFileName);
		if (!ALLOWED_AUDIO_EXTENSIONS.contains(ext)) {
			throw new ApiException(
					ApiErrorCode.VALIDATION_FAILED,
					"file",
					"Định dạng tệp không được hỗ trợ. Vui lòng dùng .mp3, .m4a, .wav, .webm, .ogg, .mp4 hoặc .flac"
			);
		}

		String effectiveKey = !speechApiKey.isBlank() ? speechApiKey : assistantApiKey;
		if (effectiveKey.isBlank()) {
			throw new ApiException(
					ApiErrorCode.VALIDATION_FAILED,
					"file",
					"Máy chủ chưa cấu hình khóa AI (GROQ_API_KEY, OPENAI_API_KEY hoặc GEMINI_API_KEY) để bóc tách audio."
			);
		}

		String resolvedMime = resolveAudioMimeType(ext, contentType);
		List<CueInput> cues;
		String source;
		Integer durationSeconds = null;

		if (effectiveKey.startsWith("gsk_")) {
			String endpoint = (!speechBaseUrl.isBlank() && !speechBaseUrl.contains("openai.com"))
					? speechBaseUrl + "/audio/transcriptions"
					: "https://api.groq.com/openai/v1/audio/transcriptions";
			String model = (!speechModel.isBlank() && !"whisper-1".equals(speechModel))
					? speechModel
					: "whisper-large-v3-turbo";
			WhisperParseResult parsed = callWhisperVerboseJson(endpoint, effectiveKey, model, audioBytes, safeFileName, resolvedMime);
			cues = mergeShortSegments(parsed.cues());
			durationSeconds = parsed.durationSeconds();
			source = "AUDIO_WHISPER";
		} else if (effectiveKey.startsWith("sk-")) {
			String endpoint = !speechBaseUrl.isBlank()
					? speechBaseUrl + "/audio/transcriptions"
					: "https://api.openai.com/openai/v1/audio/transcriptions";
			String model = !speechModel.isBlank() ? speechModel : "whisper-1";
			WhisperParseResult parsed = callWhisperVerboseJson(endpoint, effectiveKey, model, audioBytes, safeFileName, resolvedMime);
			cues = mergeShortSegments(parsed.cues());
			durationSeconds = parsed.durationSeconds();
			source = "AUDIO_WHISPER";
		} else {
			if (audioBytes.length > MAX_GEMINI_INLINE_BYTES) {
				throw new ApiException(
						ApiErrorCode.VALIDATION_FAILED,
						"file",
						"Google Gemini hỗ trợ tệp audio trực tiếp tối đa 18MB. Vui lòng nén sang MP3 nhẹ hơn hoặc dùng GROQ_API_KEY (Whisper)."
				);
			}
			cues = callGeminiAudioTranscribe(effectiveKey, audioBytes, resolvedMime);
			source = "AUDIO_GEMINI";
		}

		if (cues.isEmpty()) {
			throw new ApiException(
					ApiErrorCode.VALIDATION_FAILED,
					"file",
					"Không nhận diện được lời thoại tiếng Trung rõ ràng trong tệp audio này."
			);
		}

		boolean aiEnriched = false;
		if (enrichWithAi) {
			boolean needsEnrich = cues.stream().anyMatch(c ->
					(c.pinyin() == null || c.pinyin().isBlank())
							|| (c.translationVi() == null || c.translationVi().isBlank())
			);
			if (needsEnrich) {
				YouTubeMetadataService.EnrichResult enriched = youtubeMetadataService.enrichCuesWithAi(cues);
				cues = enriched.cues();
				aiEnriched = enriched.aiEnriched();
			} else {
				aiEnriched = true;
			}
		}

		if (durationSeconds == null || durationSeconds <= 0) {
			int maxEndMs = cues.stream().mapToInt(CueInput::endMs).max().orElse(0);
			durationSeconds = Math.max(1, (int) Math.ceil(maxEndMs / 1000.0));
		}

		log.info("Bóc tách Audio AI thành công: file={}, size={}, source={}, cues={}, aiEnriched={}",
				safeFileName, audioBytes.length, source, cues.size(), aiEnriched);

		return new ExtractCuesResponse(cues, source, "zh", aiEnriched, durationSeconds, null);
	}

	// =========================================================================
	// YOUTUBE CAPTION DISCOVERY & PARSING
	// =========================================================================

	private CaptionDiscovery discoverYouTubeCaptionTracks(String videoId) {
		// Ưu tiên 1: InnerTube ANDROID client (ít bị chặn consent & trả JSON thẳng)
		CaptionDiscovery androidResult = fetchTracksViaInnerTube(videoId, "ANDROID", "20.10.38", 30);
		if (!androidResult.tracks().isEmpty()) {
			return androidResult;
		}

		// Ưu tiên 2: InnerTube WEB client
		CaptionDiscovery webApiResult = fetchTracksViaInnerTube(videoId, "WEB", "2.20250101.00.00", null);
		if (!webApiResult.tracks().isEmpty()) {
			return webApiResult;
		}

		// Ưu tiên 3: Quét ytInitialPlayerResponse từ trang watch HTML
		return fetchTracksViaWatchPage(videoId);
	}

	private CaptionDiscovery fetchTracksViaInnerTube(String videoId, String clientName, String clientVersion, Integer androidSdk) {
		try {
			Map<String, Object> client = androidSdk != null
					? Map.of(
							"clientName", clientName,
							"clientVersion", clientVersion,
							"androidSdkVersion", androidSdk,
							"hl", "zh-CN",
							"gl", "US"
					)
					: Map.of(
							"clientName", clientName,
							"clientVersion", clientVersion,
							"hl", "zh-CN",
							"gl", "US"
					);

			String payload = objectMapper.writeValueAsString(Map.of(
					"context", Map.of("client", client),
					"videoId", videoId
			));

			HttpRequest req = HttpRequest.newBuilder()
					.uri(URI.create("https://www.youtube.com/youtubei/v1/player?prettyPrint=false"))
					.timeout(Duration.ofSeconds(8))
					.header("Content-Type", "application/json")
					.header("Accept", "application/json")
					.header("Accept-Language", "zh-CN,zh;q=0.9,en;q=0.8")
					.header("User-Agent", "ANDROID".equals(clientName)
							? "com.google.android.youtube/20.10.38 (Linux; U; Android 11) gzip"
							: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
					.POST(HttpRequest.BodyPublishers.ofString(payload, StandardCharsets.UTF_8))
					.build();

			HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
			if (resp.statusCode() != 200 || resp.body() == null || resp.body().isBlank()) {
				return new CaptionDiscovery(List.of(), null);
			}

			return parsePlayerResponseCaptions(objectMapper.readTree(resp.body()));
		} catch (Exception ex) {
			log.debug("InnerTube {} không lấy được phụ đề cho videoId={}: {}", clientName, videoId, ex.getMessage());
			return new CaptionDiscovery(List.of(), null);
		}
	}

	private CaptionDiscovery fetchTracksViaWatchPage(String videoId) {
		try {
			HttpRequest req = HttpRequest.newBuilder()
					.uri(URI.create("https://www.youtube.com/watch?v=" + videoId + "&hl=zh-CN"))
					.timeout(Duration.ofSeconds(8))
					.header("Accept-Language", "zh-CN,zh;q=0.9,en;q=0.8")
					.header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
					.GET()
					.build();

			HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
			if (resp.statusCode() != 200 || resp.body() == null) {
				return new CaptionDiscovery(List.of(), null);
			}

			String jsonBlock = extractBalancedJsonAfterMarker(resp.body(), "ytInitialPlayerResponse =");
			if (jsonBlock == null) {
				jsonBlock = extractBalancedJsonAfterMarker(resp.body(), "\"ytInitialPlayerResponse\":");
			}
			if (jsonBlock == null) {
				return new CaptionDiscovery(List.of(), null);
			}

			return parsePlayerResponseCaptions(objectMapper.readTree(jsonBlock));
		} catch (Exception ex) {
			log.debug("Watch page fallback không lấy được phụ đề cho videoId={}: {}", videoId, ex.getMessage());
			return new CaptionDiscovery(List.of(), null);
		}
	}

	private CaptionDiscovery parsePlayerResponseCaptions(JsonNode root) {
		if (root == null) {
			return new CaptionDiscovery(List.of(), null);
		}
		Integer durationSec = null;
		String lengthStr = root.path("videoDetails").path("lengthSeconds").asText("");
		if (!lengthStr.isBlank()) {
			try {
				durationSec = Integer.parseInt(lengthStr.trim());
			} catch (NumberFormatException ignored) {
				// ignore malformed duration
			}
		}

		JsonNode tracksNode = root.path("captions")
				.path("playerCaptionsTracklistRenderer")
				.path("captionTracks");

		if (!tracksNode.isArray() || tracksNode.isEmpty()) {
			return new CaptionDiscovery(List.of(), durationSec);
		}

		List<CaptionTrack> tracks = new ArrayList<>();
		for (JsonNode t : tracksNode) {
			String baseUrl = t.path("baseUrl").asText("").trim();
			String lang = t.path("languageCode").asText("").trim();
			String kind = t.path("kind").asText("").trim();
			if (!baseUrl.isBlank() && !lang.isBlank()) {
				tracks.add(new CaptionTrack(baseUrl, lang, "asr".equalsIgnoreCase(kind)));
			}
		}
		return new CaptionDiscovery(tracks, durationSec);
	}

	private CaptionTrack selectBestCaptionTrack(List<CaptionTrack> tracks, String preferredLang) {
		List<String> zhPriority = List.of("zh-hans", "zh-cn", "zh", "zh-sg", "zh-hant", "zh-tw", "zh-hk");
		String prefLower = preferredLang != null ? preferredLang.toLowerCase(Locale.ROOT) : "zh";

		// 1. Ưu tiên phụ đề thủ công tiếng Trung
		for (String code : zhPriority) {
			for (CaptionTrack t : tracks) {
				if (!t.isAsr() && t.languageCode().toLowerCase(Locale.ROOT).equals(code)) {
					return t;
				}
			}
		}
		for (CaptionTrack t : tracks) {
			if (!t.isAsr() && isChineseLang(t.languageCode())) {
				return t;
			}
		}

		// 2. Phụ đề tự động (ASR) tiếng Trung
		for (String code : zhPriority) {
			for (CaptionTrack t : tracks) {
				if (t.isAsr() && t.languageCode().toLowerCase(Locale.ROOT).equals(code)) {
					return t;
				}
			}
		}
		for (CaptionTrack t : tracks) {
			if (isChineseLang(t.languageCode())) {
				return t;
			}
		}

		// 3. Khớp preferredLang nếu người dùng chỉ định ngôn ngữ khác
		for (CaptionTrack t : tracks) {
			if (t.languageCode().toLowerCase(Locale.ROOT).startsWith(prefLower)) {
				return t;
			}
		}

		// 4. Fallback track đầu tiên (ưu tiên thủ công)
		for (CaptionTrack t : tracks) {
			if (!t.isAsr()) {
				return t;
			}
		}
		return tracks.get(0);
	}

	private List<CueInput> downloadAndParseCaptionTrack(String baseUrl) {
		String json3Url = baseUrl.contains("fmt=")
				? baseUrl.replaceAll("fmt=[^&]+", "fmt=json3")
				: (baseUrl.contains("?") ? baseUrl + "&fmt=json3" : baseUrl + "?fmt=json3");

		try {
			HttpRequest req = HttpRequest.newBuilder()
					.uri(URI.create(json3Url))
					.timeout(Duration.ofSeconds(10))
					.header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
					.GET()
					.build();
			HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
			if (resp.statusCode() == 200 && resp.body() != null && resp.body().trim().startsWith("{")) {
				List<CueInput> parsed = parseYouTubeJson3(resp.body());
				if (!parsed.isEmpty()) {
					return parsed;
				}
			}
		} catch (Exception ex) {
			log.debug("Không tải được phụ đề json3, thử fallback XML: {}", ex.getMessage());
		}

		try {
			String xmlUrl = baseUrl.replaceAll("[&?]fmt=[^&]+", "");
			HttpRequest req = HttpRequest.newBuilder()
					.uri(URI.create(xmlUrl))
					.timeout(Duration.ofSeconds(10))
					.header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
					.GET()
					.build();
			HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
			if (resp.statusCode() == 200 && resp.body() != null && !resp.body().isBlank()) {
				return parseYouTubeXml(resp.body());
			}
		} catch (Exception ex) {
			log.warn("Không tải được phụ đề XML từ YouTube: {}", ex.getMessage());
		}

		return List.of();
	}

	/**
	 * Phân tích nội dung phụ đề định dạng YouTube json3.
	 */
	public List<CueInput> parseYouTubeJson3(String jsonBody) {
		if (jsonBody == null || jsonBody.isBlank()) {
			return List.of();
		}
		try {
			JsonNode root = objectMapper.readTree(jsonBody);
			JsonNode events = root.path("events");
			if (!events.isArray()) {
				return List.of();
			}

			List<CueInput> cues = new ArrayList<>();
			for (JsonNode ev : events) {
				JsonNode segs = ev.path("segs");
				if (!segs.isArray() || segs.isEmpty()) {
					continue;
				}
				StringBuilder sb = new StringBuilder();
				for (JsonNode seg : segs) {
					sb.append(seg.path("utf8").asText(""));
				}
				String text = cleanCaptionText(sb.toString());
				if (text.isBlank()) {
					continue;
				}

				int startMs = Math.max(0, ev.path("tStartMs").asInt(0));
				int durationMs = ev.path("dDurationMs").asInt(2500);
				if (durationMs < 300) {
					durationMs = 2000;
				}
				cues.add(new CueInput(startMs, startMs + durationMs, text, "", ""));
			}
			return cues;
		} catch (Exception ex) {
			log.debug("Lỗi parse json3: {}", ex.getMessage());
			return List.of();
		}
	}

	/**
	 * Phân tích nội dung phụ đề định dạng YouTube XML timedtext (<text start dur> hoặc <p t d>).
	 */
	public List<CueInput> parseYouTubeXml(String xmlBody) {
		if (xmlBody == null || xmlBody.isBlank()) {
			return List.of();
		}

		List<CueInput> cues = new ArrayList<>();

		Matcher textMatcher = XML_TEXT_TAG_PATTERN.matcher(xmlBody);
		while (textMatcher.find()) {
			Map<String, String> attrs = parseXmlAttributes(textMatcher.group(1));
			String rawText = unescapeHtml(textMatcher.group(2).replaceAll("<[^>]+>", " "));
			String text = cleanCaptionText(rawText);
			if (text.isBlank()) continue;

			double startSec = parseDoubleSafe(attrs.get("start"), 0.0);
			double durSec = parseDoubleSafe(attrs.get("dur"), 2.5);
			int startMs = Math.max(0, (int) Math.round(startSec * 1000.0));
			int endMs = Math.max(startMs + 300, (int) Math.round((startSec + Math.max(0.3, durSec)) * 1000.0));
			cues.add(new CueInput(startMs, endMs, text, "", ""));
		}

		if (!cues.isEmpty()) {
			return cues;
		}

		Matcher pMatcher = XML_P_TAG_PATTERN.matcher(xmlBody);
		while (pMatcher.find()) {
			Map<String, String> attrs = parseXmlAttributes(pMatcher.group(1));
			String rawText = unescapeHtml(pMatcher.group(2).replaceAll("<[^>]+>", " "));
			String text = cleanCaptionText(rawText);
			if (text.isBlank()) continue;

			int startMs = Math.max(0, (int) Math.round(parseDoubleSafe(attrs.get("t"), 0.0)));
			int durMs = Math.max(300, (int) Math.round(parseDoubleSafe(attrs.get("d"), 2500.0)));
			cues.add(new CueInput(startMs, startMs + durMs, text, "", ""));
		}

		return cues;
	}

	/**
	 * Gộp các mảnh phụ đề quá ngắn liền nhau thành câu hội thoại tự nhiên (tối đa 200 câu).
	 */
	public List<CueInput> mergeShortSegments(List<CueInput> rawCues) {
		if (rawCues == null || rawCues.isEmpty()) {
			return List.of();
		}

		List<CueInput> merged = new ArrayList<>();
		for (CueInput next : rawCues) {
			String text = cleanCaptionText(next.hanzi());
			if (text.isBlank()) continue;
			int nextStart = Math.max(0, next.startMs());
			int nextEnd = Math.max(nextStart + 300, next.endMs());

			if (merged.isEmpty()) {
				merged.add(new CueInput(nextStart, nextEnd, text, next.pinyin() != null ? next.pinyin() : "", next.translationVi() != null ? next.translationVi() : ""));
				continue;
			}

			CueInput prev = merged.get(merged.size() - 1);
			int gapMs = nextStart - prev.endMs();
			int combinedDuration = Math.max(prev.endMs(), nextEnd) - prev.startMs();
			boolean prevEndsSentence = endsWithSentencePunctuation(prev.hanzi());
			String joinedText = joinSegmentText(prev.hanzi(), text);

			boolean shouldMerge = !prevEndsSentence
					&& gapMs <= 650
					&& combinedDuration <= 8000
					&& joinedText.length() <= 48
					&& (prev.endMs() - prev.startMs() < 2200 || prev.hanzi().length() < 10);

			if (shouldMerge) {
				merged.set(merged.size() - 1, new CueInput(
						prev.startMs(),
						Math.max(prev.endMs(), nextEnd),
						joinedText,
						"",
						""
				));
			} else {
				if (merged.size() >= MAX_CUES) {
					break;
				}
				// Đảm bảo mốc thời gian câu sau không bị lùi trước câu trước quá sâu
				int adjustedStart = nextStart;
				int adjustedEnd = Math.max(adjustedStart + 300, nextEnd);
				merged.add(new CueInput(adjustedStart, adjustedEnd, text, next.pinyin() != null ? next.pinyin() : "", next.translationVi() != null ? next.translationVi() : ""));
			}
		}
		return merged;
	}

	// =========================================================================
	// AI SPEECH-TO-TEXT (GROQ / OPENAI WHISPER & GEMINI AUDIO)
	// =========================================================================

	private WhisperParseResult callWhisperVerboseJson(
			String endpoint,
			String apiKey,
			String model,
			byte[] audioBytes,
			String fileName,
			String mimeType
	) {
		try {
			String boundary = "----HSKWhisperBoundary" + UUID.randomUUID().toString().replace("-", "");
			byte[] body = buildWhisperMultipartBody(boundary, audioBytes, fileName, mimeType, model);

			HttpRequest req = HttpRequest.newBuilder()
					.uri(URI.create(endpoint))
					.timeout(Duration.ofSeconds(90))
					.header("Authorization", "Bearer " + apiKey)
					.header("Content-Type", "multipart/form-data; boundary=" + boundary)
					.header("Accept", "application/json")
					.POST(HttpRequest.BodyPublishers.ofByteArray(body))
					.build();

			HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
			if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
				log.warn("Whisper API trả lỗi HTTP {}: {}", resp.statusCode(), truncate(resp.body(), 300));
				throw new ApiException(
						ApiErrorCode.VALIDATION_FAILED,
						"file",
						"Dịch vụ AI Whisper tạm thời từ chối xử lý audio (HTTP " + resp.statusCode() + "). Vui lòng kiểm tra khóa API hoặc thử lại với tệp MP3 nhỏ hơn."
				);
			}

			return parseWhisperVerboseJson(resp.body());
		} catch (ApiException ex) {
			throw ex;
		} catch (Exception ex) {
			log.warn("Lỗi gọi Whisper API: {}", ex.getMessage());
			throw new ApiException(
					ApiErrorCode.VALIDATION_FAILED,
					"file",
					"Không thể kết nối tới dịch vụ AI Whisper để bóc tách audio: " + ex.getMessage()
			);
		}
	}

	/**
	 * Phân tích kết quả JSON định dạng `verbose_json` của Groq/OpenAI Whisper (có mảng segments[]).
	 */
	public WhisperParseResult parseWhisperVerboseJson(String jsonBody) {
		if (jsonBody == null || jsonBody.isBlank()) {
			return new WhisperParseResult(List.of(), null);
		}
		try {
			JsonNode root = objectMapper.readTree(jsonBody);
			Integer durationSeconds = root.has("duration") && root.path("duration").isNumber()
					? Math.max(1, (int) Math.ceil(root.path("duration").asDouble()))
					: null;

			List<CueInput> cues = new ArrayList<>();
			JsonNode segments = root.path("segments");
			if (segments.isArray() && !segments.isEmpty()) {
				for (JsonNode seg : segments) {
					String text = cleanCaptionText(seg.path("text").asText(""));
					if (text.isBlank()) continue;
					int startMs = Math.max(0, (int) Math.round(seg.path("start").asDouble(0.0) * 1000.0));
					int endMs = Math.max(startMs + 400, (int) Math.round(seg.path("end").asDouble(startMs / 1000.0 + 2.0) * 1000.0));
					cues.add(new CueInput(startMs, endMs, text, "", ""));
					if (cues.size() >= MAX_CUES) break;
				}
			} else {
				String fullText = cleanCaptionText(root.path("text").asText(""));
				if (!fullText.isBlank()) {
					int endMs = durationSeconds != null ? durationSeconds * 1000 : 5000;
					cues.add(new CueInput(0, Math.max(1000, endMs), fullText, "", ""));
				}
			}

			return new WhisperParseResult(cues, durationSeconds);
		} catch (Exception ex) {
			log.warn("Lỗi phân tích phản hồi Whisper verbose_json: {}", ex.getMessage());
			return new WhisperParseResult(List.of(), null);
		}
	}

	private List<CueInput> callGeminiAudioTranscribe(String apiKey, byte[] audioBytes, String mimeType) {
		try {
			String prompt = """
					Hãy nghe kỹ tệp âm thanh tiếng Trung đính kèm và bóc tách chính xác thành từng câu lời thoại có mốc thời gian (millisecond).
					Trả về DUY NHẤT 1 mảng JSON hợp lệ (không thêm markdown, không giải thích ngoài JSON), mỗi phần tử gồm:
					{"startMs": 0, "endMs": 3200, "hanzi": "你好", "pinyin": "Nǐ hǎo", "translationVi": "Xin chào"}
					Yêu cầu: startMs < endMs, chữ Hán giản thể chuẩn xác, Pinyin có dấu thanh điệu, dịch tiếng Việt tự nhiên.
					""";

			Map<String, Object> bodyMap = Map.of(
					"contents", List.of(Map.of(
							"parts", List.of(
									Map.of("text", prompt),
									Map.of("inlineData", Map.of(
											"mimeType", mimeType,
											"data", Base64.getEncoder().encodeToString(audioBytes)
									))
							)
					)),
					"generationConfig", Map.of("temperature", 0.1)
			);

			String url = googleBaseUrl + "/models/" + geminiModel + ":generateContent?key=" + apiKey;
			HttpRequest req = HttpRequest.newBuilder()
					.uri(URI.create(url))
					.timeout(Duration.ofSeconds(90))
					.header("Content-Type", "application/json")
					.header("Accept", "application/json")
					.POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(bodyMap), StandardCharsets.UTF_8))
					.build();

			HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
			if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
				log.warn("Gemini Audio API trả lỗi HTTP {}: {}", resp.statusCode(), truncate(resp.body(), 300));
				throw new ApiException(
						ApiErrorCode.VALIDATION_FAILED,
						"file",
						"Dịch vụ Google Gemini tạm thời không xử lý được tệp audio này (HTTP " + resp.statusCode() + ")."
				);
			}

			JsonNode root = objectMapper.readTree(resp.body());
			String rawText = root.path("candidates").path(0).path("content").path("parts").path(0).path("text").asText("");
			return parseGeminiTranscriptJson(rawText);
		} catch (ApiException ex) {
			throw ex;
		} catch (Exception ex) {
			log.warn("Lỗi gọi Gemini Audio API: {}", ex.getMessage());
			throw new ApiException(
					ApiErrorCode.VALIDATION_FAILED,
					"file",
					"Không thể kết nối tới Google Gemini để bóc tách audio: " + ex.getMessage()
			);
		}
	}

	/**
	 * Phân tích mảng JSON lời thoại do Gemini trả về.
	 */
	public List<CueInput> parseGeminiTranscriptJson(String rawText) {
		if (rawText == null || rawText.isBlank()) {
			return List.of();
		}
		int startIdx = rawText.indexOf('[');
		int endIdx = rawText.lastIndexOf(']');
		if (startIdx < 0 || endIdx <= startIdx) {
			return List.of();
		}
		try {
			JsonNode arr = objectMapper.readTree(rawText.substring(startIdx, endIdx + 1));
			if (!arr.isArray()) {
				return List.of();
			}
			List<CueInput> cues = new ArrayList<>();
			for (JsonNode item : arr) {
				String hanzi = cleanCaptionText(item.path("hanzi").asText(""));
				if (hanzi.isBlank()) continue;
				int startMs = Math.max(0, item.path("startMs").asInt(0));
				int endMs = Math.max(startMs + 400, item.path("endMs").asInt(startMs + 2500));
				String pinyin = item.path("pinyin").asText("").trim();
				String translationVi = item.path("translationVi").asText("").trim();
				cues.add(new CueInput(startMs, endMs, hanzi, pinyin, translationVi));
				if (cues.size() >= MAX_CUES) break;
			}
			return cues;
		} catch (Exception ex) {
			log.debug("Lỗi parse Gemini transcript JSON: {}", ex.getMessage());
			return List.of();
		}
	}

	// =========================================================================
	// UTILITIES
	// =========================================================================

	private byte[] buildWhisperMultipartBody(
			String boundary,
			byte[] audioBytes,
			String fileName,
			String mimeType,
			String model
	) throws IOException {
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		String lineEnd = "\r\n";

		writeFormField(out, boundary, "model", model);
		writeFormField(out, boundary, "language", "zh");
		writeFormField(out, boundary, "response_format", "verbose_json");
		writeFormField(out, boundary, "timestamp_granularities[]", "segment");

		out.write(("--" + boundary + lineEnd).getBytes(StandardCharsets.UTF_8));
		out.write(("Content-Disposition: form-data; name=\"file\"; filename=\"" + fileName.replace("\"", "") + "\"" + lineEnd)
				.getBytes(StandardCharsets.UTF_8));
		out.write(("Content-Type: " + mimeType + lineEnd + lineEnd).getBytes(StandardCharsets.UTF_8));
		out.write(audioBytes);
		out.write(lineEnd.getBytes(StandardCharsets.UTF_8));
		out.write(("--" + boundary + "--" + lineEnd).getBytes(StandardCharsets.UTF_8));
		return out.toByteArray();
	}

	private void writeFormField(ByteArrayOutputStream out, String boundary, String name, String value) throws IOException {
		String lineEnd = "\r\n";
		out.write(("--" + boundary + lineEnd).getBytes(StandardCharsets.UTF_8));
		out.write(("Content-Disposition: form-data; name=\"" + name + "\"" + lineEnd + lineEnd).getBytes(StandardCharsets.UTF_8));
		out.write(value.getBytes(StandardCharsets.UTF_8));
		out.write(lineEnd.getBytes(StandardCharsets.UTF_8));
	}

	private String extractBalancedJsonAfterMarker(String html, String marker) {
		int idx = html.indexOf(marker);
		if (idx < 0) return null;
		int braceStart = html.indexOf('{', idx + marker.length());
		if (braceStart < 0) return null;

		int depth = 0;
		boolean inString = false;
		boolean escaped = false;
		for (int i = braceStart; i < html.length(); i++) {
			char ch = html.charAt(i);
			if (inString) {
				if (escaped) {
					escaped = false;
				} else if (ch == '\\') {
					escaped = true;
				} else if (ch == '"') {
					inString = false;
				}
			} else {
				if (ch == '"') {
					inString = true;
				} else if (ch == '{') {
					depth++;
				} else if (ch == '}') {
					depth--;
					if (depth == 0) {
						return html.substring(braceStart, i + 1);
					}
				}
			}
		}
		return null;
	}

	private Map<String, String> parseXmlAttributes(String attrText) {
		java.util.HashMap<String, String> map = new java.util.HashMap<>();
		Matcher m = XML_ATTR_PATTERN.matcher(attrText);
		while (m.find()) {
			map.put(m.group(1), m.group(2));
		}
		return map;
	}

	private String unescapeHtml(String text) {
		if (text == null || text.isEmpty()) return "";
		String replaced = text
				.replace("&amp;", "&")
				.replace("&lt;", "<")
				.replace("&gt;", ">")
				.replace("&quot;", "\"")
				.replace("&#39;", "'")
				.replace("&apos;", "'");
		Matcher matcher = NUMERIC_ENTITY_PATTERN.matcher(replaced);
		StringBuilder sb = new StringBuilder();
		while (matcher.find()) {
			boolean hex = "x".equalsIgnoreCase(matcher.group(1));
			try {
				int cp = Integer.parseInt(matcher.group(2), hex ? 16 : 10);
				matcher.appendReplacement(sb, Matcher.quoteReplacement(new String(Character.toChars(cp))));
			} catch (IllegalArgumentException ignored) {
				matcher.appendReplacement(sb, Matcher.quoteReplacement(matcher.group(0)));
			}
		}
		matcher.appendTail(sb);
		return sb.toString();
	}

	private String cleanCaptionText(String raw) {
		if (raw == null) return "";
		String cleaned = raw
				.replace("\uFEFF", "")
				.replace('\r', ' ')
				.replace('\n', ' ')
				.replaceAll("\\s+", " ")
				.trim();
		if (cleaned.isEmpty() || NOISE_ONLY_PATTERN.matcher(cleaned).matches()) {
			return "";
		}
		return cleaned;
	}

	private boolean endsWithSentencePunctuation(String text) {
		if (text == null || text.isEmpty()) return false;
		char last = text.charAt(text.length() - 1);
		return last == '。' || last == '！' || last == '？' || last == '!' || last == '?' || last == '.';
	}

	private String joinSegmentText(String first, String second) {
		if (first.isEmpty()) return second;
		if (second.isEmpty()) return first;
		char lastChar = first.charAt(first.length() - 1);
		char firstChar = second.charAt(0);
		boolean bothCjk = isCjkChar(lastChar) && isCjkChar(firstChar);
		return bothCjk ? first + "，" + second : first + " " + second;
	}

	private boolean isCjkChar(char ch) {
		Character.UnicodeBlock block = Character.UnicodeBlock.of(ch);
		return block == Character.UnicodeBlock.CJK_UNIFIED_IDEOGRAPHS
				|| block == Character.UnicodeBlock.CJK_UNIFIED_IDEOGRAPHS_EXTENSION_A
				|| block == Character.UnicodeBlock.CJK_COMPATIBILITY_IDEOGRAPHS;
	}

	private boolean isChineseLang(String langCode) {
		if (langCode == null) return false;
		String lower = langCode.toLowerCase(Locale.ROOT);
		return lower.equals("zh") || lower.startsWith("zh-");
	}

	private double parseDoubleSafe(String val, double fallback) {
		if (val == null || val.isBlank()) return fallback;
		try {
			return Double.parseDouble(val.trim());
		} catch (NumberFormatException ex) {
			return fallback;
		}
	}

	private String extractExtension(String fileName) {
		int dot = fileName.lastIndexOf('.');
		if (dot < 0 || dot == fileName.length() - 1) return "";
		return fileName.substring(dot + 1).toLowerCase(Locale.ROOT);
	}

	private String resolveAudioMimeType(String ext, String contentType) {
		if (contentType != null && (contentType.startsWith("audio/") || contentType.startsWith("video/"))) {
			return contentType;
		}
		return switch (ext) {
			case "mp3", "mpga", "mpeg" -> "audio/mpeg";
			case "m4a" -> "audio/mp4";
			case "wav" -> "audio/wav";
			case "webm" -> "audio/webm";
			case "ogg" -> "audio/ogg";
			case "flac" -> "audio/flac";
			case "aac" -> "audio/aac";
			case "mp4" -> "video/mp4";
			default -> "audio/mpeg";
		};
	}

	private String truncate(String s, int maxLen) {
		if (s == null) return "";
		return s.length() <= maxLen ? s : s.substring(0, maxLen) + "...";
	}

	private record CaptionTrack(String baseUrl, String languageCode, boolean isAsr) {}

	private record CaptionDiscovery(List<CaptionTrack> tracks, Integer durationSeconds) {}

	public record WhisperParseResult(List<CueInput> cues, Integer durationSeconds) {}
}

