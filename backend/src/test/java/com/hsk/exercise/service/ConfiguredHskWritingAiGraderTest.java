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

	@Test
	@DisplayName("HSK 3 Đặt câu (WRITE_SENTENCE_MAKE): chặn câu thiếu từ cho sẵn, câu lặp từ khóa và parse scoreRatio điểm thành phần")
	void sentenceMake_preGuardAndPartialScoreRatioParsing() {
		WritingGradingCandidate missingKeyword = new WritingGradingCandidate(
				201L, 66, 3, "WRITE_SENTENCE_MAKE",
				"决定", "juédìng", List.of("我决定明天去北京。"), "我明天去北京旅游。"
		);
		WritingGradingCandidate pairedMissingSecond = new WritingGradingCandidate(
				202L, 67, 3, "WRITE_SENTENCE_MAKE",
				"虽然……但是……", null, List.of("虽然下雨了，但是他还是来了。"), "虽然下雨了，我去了。"
		);
		WritingGradingCandidate tooShortRepeat = new WritingGradingCandidate(
				203L, 68, 3, "WRITE_SENTENCE_MAKE",
				"决定", null, List.of("我决定学汉语。"), "决定。"
		);
		WritingGradingCandidate validSentence = new WritingGradingCandidate(
				204L, 69, 3, "WRITE_SENTENCE_MAKE",
				"决定", null, List.of("我决定明天去北京。"), "他决定明年去中国留学。"
		);

		Map<Long, WritingAiVerdict> verdicts = fakeGrader.gradeBatch(
				List.of(missingKeyword, pairedMissingSecond, tooShortRepeat, validSentence)
		);

		assertNotNull(verdicts.get(201L));
		assertFalse(verdicts.get(201L).accepted());
		assertEquals(0.0, verdicts.get(201L).scoreRatio());
		assertTrue(verdicts.get(201L).feedback().contains("决定"));

		assertNotNull(verdicts.get(202L));
		assertFalse(verdicts.get(202L).accepted());
		assertTrue(verdicts.get(202L).feedback().contains("但是"));

		assertNotNull(verdicts.get(203L));
		assertFalse(verdicts.get(203L).accepted());
		assertEquals(0.0, verdicts.get(203L).scoreRatio());

		// Câu hợp lệ vượt qua tiền lọc (chế độ fake không gọi LLM)
		assertFalse(verdicts.containsKey(204L));

		String partialJson = """
				[
				  {"questionId": 301, "accepted": true, "scoreRatio": 0.75, "feedback": "Dùng đúng từ '决定', câu rõ nghĩa nhưng thiếu trợ từ cuối câu."},
				  {"questionId": 302, "accepted": false, "scoreRatio": 0.4, "feedback": "Có dùng từ cho sẵn nhưng trật tự ngữ pháp chưa tự nhiên."}
				]
				""";
		Map<Long, WritingAiVerdict> parsed = fakeGrader.parseVerdictsJson(partialJson);
		assertEquals(2, parsed.size());
		assertTrue(parsed.get(301L).accepted());
		assertEquals(0.75, parsed.get(301L).scoreRatio());
		assertFalse(parsed.get(302L).accepted());
		assertEquals(0.4, parsed.get(302L).scoreRatio());
	}
}

