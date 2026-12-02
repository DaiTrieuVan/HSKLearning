package com.hsk.listening;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.hsk.aiassistant.port.AssistantAnswerResult;
import com.hsk.common.api.ApiErrorCode;
import com.hsk.common.api.ApiException;
import com.hsk.listening.dto.CreateListeningVideoRequest.CueInput;
import com.hsk.listening.service.ListeningAutoExtractService;
import com.hsk.listening.service.YouTubeMetadataService;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class ListeningAutoExtractTest {

	private final YouTubeMetadataService metadataService = new YouTubeMetadataService(
			(systemPrompt, question) -> new AssistantAnswerResult(true, "[]")
	);

	private final ListeningAutoExtractService extractService = new ListeningAutoExtractService(
			metadataService,
			"",
			"",
			"",
			"",
			"gemini-3.1-flash-lite",
			"https://generativelanguage.googleapis.com/v1beta"
	);

	@Test
	@DisplayName("Phân tích chính xác phụ đề YouTube định dạng json3 và bỏ qua nhiễu âm nhạc")
	void parsesYouTubeJson3Accurately() {
		String json3 = """
				{
				  "events": [
				    {"tStartMs": 500, "dDurationMs": 1200, "segs": [{"utf8": "[音乐]"}]},
				    {"tStartMs": 1800, "dDurationMs": 2400, "segs": [{"utf8": "你好"}, {"utf8": "，请问"}]},
				    {"tStartMs": 4500, "dDurationMs": 3100, "segs": [{"utf8": "你叫什么名字？"}]}
				  ]
				}
				""";

		List<CueInput> cues = extractService.parseYouTubeJson3(json3);
		assertEquals(2, cues.size());
		assertEquals(1800, cues.get(0).startMs());
		assertEquals(4200, cues.get(0).endMs());
		assertEquals("你好，请问", cues.get(0).hanzi());
		assertEquals(4500, cues.get(1).startMs());
		assertEquals(7600, cues.get(1).endMs());
		assertEquals("你叫什么名字？", cues.get(1).hanzi());
	}

	@Test
	@DisplayName("Phân tích phụ đề YouTube định dạng XML timedtext (<text> và HTML entities)")
	void parsesYouTubeXmlTimedTextAccurately() {
		String xml = """
				<?xml version="1.0" encoding="utf-8" ?>
				<transcript>
				  <text start="1.5" dur="2.2">早上好 &amp; 你好</text>
				  <text start="4.0" dur="3.0">我很高兴认识你！</text>
				</transcript>
				""";

		List<CueInput> cues = extractService.parseYouTubeXml(xml);
		assertEquals(2, cues.size());
		assertEquals(1500, cues.get(0).startMs());
		assertEquals(3700, cues.get(0).endMs());
		assertEquals("早上好 & 你好", cues.get(0).hanzi());
		assertEquals(4000, cues.get(1).startMs());
		assertEquals(7000, cues.get(1).endMs());
	}

	@Test
	@DisplayName("Gộp thông minh các mảnh phụ đề quá ngắn chưa kết thúc câu và giữ nguyên câu hoàn chỉnh")
	void mergesFragmentedShortSegmentsNaturally() {
		List<CueInput> fragmented = List.of(
				new CueInput(1000, 2100, "你好", "", ""),
				new CueInput(2300, 3900, "请问去北京怎么走？", "", ""),
				new CueInput(4100, 6200, "一直往前走。", "", "")
		);

		List<CueInput> merged = extractService.mergeShortSegments(fragmented);
		assertEquals(2, merged.size());
		assertEquals(1000, merged.get(0).startMs());
		assertEquals(3900, merged.get(0).endMs());
		assertEquals("你好，请问去北京怎么走？", merged.get(0).hanzi());
		assertEquals("一直往前走。", merged.get(1).hanzi());
	}

	@Test
	@DisplayName("Phân tích phản hồi Whisper verbose_json thành danh sách câu và tổng thời lượng")
	void parsesWhisperVerboseJsonSegments() {
		String whisperJson = """
				{
				  "task": "transcribe",
				  "language": "chinese",
				  "duration": 9.4,
				  "text": "你好。欢迎来到北京。",
				  "segments": [
				    {"id": 0, "start": 0.25, "end": 2.40, "text": "你好。"},
				    {"id": 1, "start": 2.80, "end": 6.15, "text": "欢迎来到北京。"}
				  ]
				}
				""";

		ListeningAutoExtractService.WhisperParseResult result = extractService.parseWhisperVerboseJson(whisperJson);
		assertEquals(10, result.durationSeconds());
		assertEquals(2, result.cues().size());
		assertEquals(250, result.cues().get(0).startMs());
		assertEquals(2400, result.cues().get(0).endMs());
		assertEquals("你好。", result.cues().get(0).hanzi());
		assertEquals(2800, result.cues().get(1).startMs());
		assertEquals(6150, result.cues().get(1).endMs());
	}

	@Test
	@DisplayName("Phân tích mảng JSON lời thoại do Gemini trả về (kể cả bọc trong markdown code fence)")
	void parsesGeminiTranscriptJson() {
		String geminiRaw = """
				```json
				[
				  {"startMs": 0, "endMs": 2800, "hanzi": "你好", "pinyin": "Nǐ hǎo", "translationVi": "Xin chào"},
				  {"startMs": 3000, "endMs": 5600, "hanzi": "谢谢你", "pinyin": "Xièxie nǐ", "translationVi": "Cảm ơn bạn"}
				]
				```
				""";

		List<CueInput> cues = extractService.parseGeminiTranscriptJson(geminiRaw);
		assertEquals(2, cues.size());
		assertEquals("Nǐ hǎo", cues.get(0).pinyin());
		assertEquals("Cảm ơn bạn", cues.get(1).translationVi());
	}

	@Test
	@DisplayName("Từ chối tệp audio sai định dạng hoặc thiếu khóa AI với mã lỗi VALIDATION_FAILED rõ ràng")
	void rejectsUnsupportedAudioExtensionAndMissingApiKey() {
		ApiException badExt = assertThrows(
				ApiException.class,
				() -> extractService.transcribeAudio(new byte[]{1, 2, 3}, "document.pdf", "application/pdf", true)
		);
		assertEquals(ApiErrorCode.VALIDATION_FAILED, badExt.code());

		ApiException missingKey = assertThrows(
				ApiException.class,
				() -> extractService.transcribeAudio(new byte[]{1, 2, 3}, "lesson1.mp3", "audio/mpeg", true)
		);
		assertEquals(ApiErrorCode.VALIDATION_FAILED, missingKey.code());
		assertTrue(missingKey.getMessage().contains("GROQ_API_KEY"));
	}
}
