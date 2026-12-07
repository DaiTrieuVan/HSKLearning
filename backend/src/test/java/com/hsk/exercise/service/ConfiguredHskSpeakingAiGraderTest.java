package com.hsk.exercise.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.hsk.exercise.service.HskSpeakingAiGrader.SpeakingAiVerdict;
import com.hsk.exercise.service.HskSpeakingAiGrader.SpeakingGradingCandidate;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class ConfiguredHskSpeakingAiGraderTest {

	private ConfiguredHskSpeakingAiGrader fakeGrader() {
		return new ConfiguredHskSpeakingAiGrader("fake", "", "", "", "gemini-3.1-flash-lite", "", 5000);
	}

	@Test
	@DisplayName("Pre-guard chặn bài nói rỗng hoặc không có chữ Hán với 0 điểm")
	void preGuard_rejectsEmptyOrNonHanziTranscripts() {
		ConfiguredHskSpeakingAiGrader grader = fakeGrader();
		Map<Long, SpeakingAiVerdict> verdicts = grader.gradeBatch(List.of(
				new SpeakingGradingCandidate(
						101L, 79, 3, HskExamTemplateBlueprint.FORMAT_SPEAK_PICTURE_DESC,
						null, List.of("他在图书馆看书。"), "   ", 0.0
				),
				new SpeakingGradingCandidate(
						102L, 84, 3, HskExamTemplateBlueprint.FORMAT_SPEAK_OPEN_RESPONSE,
						"你平时喜欢做什么运动？", List.of("我平时喜欢跑步。"), "hello world 123", 65.0
				)
		));

		assertEquals(2, verdicts.size());
		assertEquals(0.0, verdicts.get(101L).contentScore());
		assertEquals(0.0, verdicts.get(102L).contentScore());
		assertNotNull(verdicts.get(101L).feedback());
		assertTrue(verdicts.get(102L).feedback().contains("tiếng Trung"));
	}

	@Test
	@DisplayName("Fallback offline chấm bảo thủ theo độ dài chữ Hán cho Nhìn tranh mô tả & Trả lời câu hỏi mở")
	void fakeFallback_scoresPictureDescAndOpenResponseConservatively() {
		ConfiguredHskSpeakingAiGrader grader = fakeGrader();
		Map<Long, SpeakingAiVerdict> verdicts = grader.gradeBatch(List.of(
				new SpeakingGradingCandidate(
						201L, 79, 3, HskExamTemplateBlueprint.FORMAT_SPEAK_PICTURE_DESC,
						null, List.of("两个朋友在咖啡馆聊天。"), "两个朋友在咖啡馆里一边喝咖啡一边聊天。", 82.0
				),
				new SpeakingGradingCandidate(
						202L, 80, 3, HskExamTemplateBlueprint.FORMAT_SPEAK_PICTURE_DESC,
						null, List.of("他在跑步。"), "跑步", 70.0
				),
				new SpeakingGradingCandidate(
						203L, 84, 3, HskExamTemplateBlueprint.FORMAT_SPEAK_OPEN_RESPONSE,
						"请介绍一下你最喜欢的季节。", List.of("我最喜欢秋天。"),
						"我最喜欢秋天，因为秋天的天气不冷也不热，非常舒服。我经常在周末和朋友去公园散步拍照。", 88.0
				),
				new SpeakingGradingCandidate(
						204L, 85, 3, HskExamTemplateBlueprint.FORMAT_SPEAK_OPEN_RESPONSE,
						"你周末一般怎么安排？", List.of("我周末经常学习汉语。"),
						"在家睡觉。", 60.0
				)
		));

		assertEquals(80.0, verdicts.get(201L).contentScore());
		assertEquals(45.0, verdicts.get(202L).contentScore());
		assertEquals(80.0, verdicts.get(203L).contentScore());
		assertEquals(45.0, verdicts.get(204L).contentScore());

		// Kiểm tra thêm dạng SPEAK_RETELL (HSK 4 Nghe & kể lại)
		Map<Long, SpeakingAiVerdict> retellVerdicts = grader.gradeBatch(List.of(
				new SpeakingGradingCandidate(
						205L, 71, 4, HskExamTemplateBlueprint.FORMAT_SPEAK_RETELL,
						null, List.of("王经理因为航班延误，所以会议改到了明天上午九点。"),
						"王经理本来今天下午要开会，但是因为飞机晚点了，所以会议改到明天上午九点举行。", 84.0
				),
				new SpeakingGradingCandidate(
						206L, 72, 4, HskExamTemplateBlueprint.FORMAT_SPEAK_RETELL,
						null, List.of("这段话介绍了线上购物的优点。"),
						"网上买东西。", 70.0
				)
		));
		assertEquals(80.0, retellVerdicts.get(205L).contentScore());
		assertEquals(45.0, retellVerdicts.get(206L).contentScore());
	}

	@Test
	@DisplayName("parseVerdictsJson đọc chuẩn JSON trần, markdown code fence, object bọc results và kẹp điểm 0..100")
	void parseVerdictsJson_handlesCodeFencesClampingAndInvalidInput() {
		ConfiguredHskSpeakingAiGrader grader = fakeGrader();

		String fenced = """
				```json
				[
				  {"questionId": 301, "contentScore": 120.5, "feedback": "Mô tả tranh đầy đủ, tự nhiên."},
				  {"questionId": 302, "contentScore": -10, "feedback": "Lạc đề hoàn toàn."}
				]
				```
				""";
		Map<Long, SpeakingAiVerdict> parsedFenced = grader.parseVerdictsJson(fenced);
		assertEquals(2, parsedFenced.size());
		assertEquals(100.0, parsedFenced.get(301L).contentScore());
		assertEquals(0.0, parsedFenced.get(302L).contentScore());
		assertEquals("Mô tả tranh đầy đủ, tự nhiên.", parsedFenced.get(301L).feedback());

		String wrapped = """
				{"results": [{"questionId": 401, "contentScore": 76.5, "feedback": "Đúng trọng tâm câu hỏi."}]}
				""";
		Map<Long, SpeakingAiVerdict> parsedWrapped = grader.parseVerdictsJson(wrapped);
		assertEquals(1, parsedWrapped.size());
		assertEquals(76.5, parsedWrapped.get(401L).contentScore());

		assertTrue(grader.parseVerdictsJson("not valid json").isEmpty());
		assertTrue(grader.parseVerdictsJson("").isEmpty());
	}
}

