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

	@Test
	@DisplayName("HSK 4 Nhìn tranh đặt câu (WRITE_PICTURE_SENTENCE) & Đoạn văn ≥ 80 chữ (WRITE_SHORT_ESSAY): tiền lọc từ khóa, ngưỡng ngắn và giới hạn 1200 ký tự")
	void hsk4PictureSentenceAndShortEssay_preGuardChecks() {
		WritingGradingCandidate picMissingWord = new WritingGradingCandidate(
				401L, 65, 4, "WRITE_PICTURE_SENTENCE",
				"坚持", "jiānchí", List.of("虽然下雨了，他仍然坚持跑步。"), "虽然下雨了，他还在跑步。"
		);
		WritingGradingCandidate picValid = new WritingGradingCandidate(
				402L, 66, 4, "WRITE_PICTURE_SENTENCE",
				"坚持", "jiānchí", List.of("虽然下雨了，他仍然坚持跑步。"), "他每天早上都坚持去公园锻炼身体。"
		);
		WritingGradingCandidate essayTooShort = new WritingGradingCandidate(
				403L, 70, 4, "WRITE_SHORT_ESSAY",
				"请以“一次难忘的旅行”为题，写一段不少于80字的短文。", null,
				List.of("去年夏天我和朋友去了桂林。"), "去年我去了桂林。", 80
		);
		String validEssayText = "去年夏天，我和两位好朋友一起去桂林旅行，那真是一次非常难忘的经历。出发前我们认真做好了计划，先坐高铁到达桂林，然后乘船欣赏了美丽的山水风景。虽然路上有一天下了大雨，大家有点儿累，但是我们一边聊天一边拍照，拍了很多漂亮的照片。晚上我们还品尝了当地最有名的桂林米粉。通过这次旅行，我不仅放松了心情，而且更加珍惜和朋友在一起的时光。";
		WritingGradingCandidate essayValid = new WritingGradingCandidate(
				404L, 70, 4, "WRITE_SHORT_ESSAY",
				"请以“一次难忘的旅行”为题，写一段不少于80字的短文。", null,
				List.of("范文参考"), validEssayText, 80
		);

		assertTrue(ConfiguredHskWritingAiGrader.countHanzi(validEssayText) >= 80);

		Map<Long, WritingAiVerdict> verdicts = fakeGrader.gradeBatch(
				List.of(picMissingWord, picValid, essayTooShort, essayValid)
		);

		assertNotNull(verdicts.get(401L));
		assertFalse(verdicts.get(401L).accepted());
		assertTrue(verdicts.get(401L).feedback().contains("坚持"));

		assertNotNull(verdicts.get(403L));
		assertFalse(verdicts.get(403L).accepted());
		assertTrue(verdicts.get(403L).feedback().contains("80"));

		// Câu nhìn tranh & bài luận >= 80 chữ hợp lệ vượt qua tiền lọc (chế độ fake không gọi LLM)
		assertFalse(verdicts.containsKey(402L));
		assertFalse(verdicts.containsKey(404L));
	}
}

