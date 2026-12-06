package com.hsk.exercise.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.hsk.exercise.service.HskWritingAiGrader.WritingAiVerdict;
import com.hsk.exercise.service.HskWritingAiGrader.WritingGradingCandidate;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class ConfiguredHskWritingAiGraderTest {

	private final ConfiguredHskWritingAiGrader fakeGrader = new ConfiguredHskWritingAiGrader(
			"fake", "", "", "", "gemini-3.1-flash-lite", "https://generativelanguage.googleapis.com/v1beta", 5000
	);

	@Test
	@DisplayName("Tiền lọc tất định: từ chối ngay Pinyin/Latin và chuỗi quá dài không cần gọi LLM")
	void preGuard_rejectsNonHanziAndOversizedAnswers() {
		WritingGradingCandidate pinyinOnly = new WritingGradingCandidate(
				101L, 56, 2, "WRITE_HANZI_CONTEXT",
				"你想喝（　　　）还是喝咖啡？", "Nǐ xiǎng hē ( ______ ) háishi hē kāfēi?",
				List.of("茶"), "cha"
		);
		WritingGradingCandidate tooLong = new WritingGradingCandidate(
				102L, 57, 2, "WRITE_HANZI_CONTEXT",
				"你想喝（　　　）还是喝咖啡？", null,
				List.of("茶"), "茶".repeat(90)
		);
		WritingGradingCandidate normalHanzi = new WritingGradingCandidate(
				103L, 58, 2, "WRITE_HANZI_CONTEXT",
				"你想喝（　　　）还是喝咖啡？", null,
				List.of("茶"), "水"
		);

		Map<Long, WritingAiVerdict> verdicts = fakeGrader.gradeBatch(List.of(pinyinOnly, tooLong, normalHanzi));

		assertNotNull(verdicts.get(101L));
		assertFalse(verdicts.get(101L).accepted());
		assertTrue(verdicts.get(101L).feedback().contains("chữ Hán"));

		assertNotNull(verdicts.get(102L));
		assertFalse(verdicts.get(102L).accepted());

		// Ở chế độ fake, ứng viên chữ Hán hợp lệ trả về rỗng (fallback an toàn về Tầng 1)
		assertFalse(verdicts.containsKey(103L));
	}

	@Test
	@DisplayName("Parse linh hoạt JSON mảng thuần, markdown code fence, object bọc và fallback an toàn khi JSON lỗi")
	void parseVerdictsJson_handlesMultipleFormatsSafely() {
		String fenced = """
				```json
				[
				  {"questionId": 10, "accepted": true, "feedback": "Từ '水' hợp ngữ cảnh lựa chọn đồ uống."},
				  {"questionId": 11, "accepted": false, "feedback": "Trùng với '咖啡' ở vế sau."}
				]
				```
				""";

		Map<Long, WritingAiVerdict> parsed = fakeGrader.parseVerdictsJson(fenced);
		assertEquals(2, parsed.size());
		assertTrue(parsed.get(10L).accepted());
		assertEquals("Từ '水' hợp ngữ cảnh lựa chọn đồ uống.", parsed.get(10L).feedback());
		assertFalse(parsed.get(11L).accepted());

		String wrapped = "{\"results\": [{\"questionId\": 20, \"accepted\": true, \"feedback\": \"Hợp lý\"}]}";
		Map<Long, WritingAiVerdict> parsedWrapped = fakeGrader.parseVerdictsJson(wrapped);
		assertEquals(1, parsedWrapped.size());
		assertTrue(parsedWrapped.get(20L).accepted());

		Map<Long, WritingAiVerdict> invalid = fakeGrader.parseVerdictsJson("not a json response at all");
		assertTrue(invalid.isEmpty());
	}
}

