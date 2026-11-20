package com.hsk.pronunciation;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.hsk.pronunciation.adapter.ConfiguredSpeechAssessmentProvider;
import com.hsk.pronunciation.port.PronunciationAssessmentResult;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * Unit test cho thuật toán chấm điểm và phát hiện lỗi ngôn ngữ của ConfiguredSpeechAssessmentProvider.
 */
class SpeechAssessmentScoringTest {

	private ConfiguredSpeechAssessmentProvider provider;

	@BeforeEach
	void setUp() {
		provider = new ConfiguredSpeechAssessmentProvider(
				"fake", "", "", "whisper-1", "", "", 15000
		);
	}

	@Test
	@DisplayName("Phát hiện học sinh nói tiếng Anh thay vì tiếng Trung -> WRONG_LANGUAGE và 0 điểm tuyệt đối")
	void testSpokenEnglishDetectedAsWrongLanguage() {
		PronunciationAssessmentResult result = provider.evaluateTranscribedSpeech(
				"你好", "Hello, how are you?", "english"
		);

		assertEquals("WRONG_LANGUAGE", result.feedbackCode());
		assertEquals(0.0, result.overallScore());
		assertEquals(0.0, result.accuracyScore());
		assertEquals(0.0, result.fluencyScore());
		assertEquals(0.0, result.completenessScore());
		assertEquals("Hello, how are you?", result.recognizedText());
		assertTrue(result.feedbackMessage().contains("tiếng Anh"));
		assertTrue(result.feedbackMessage().contains("Hello, how are you?"));
	}

	@Test
	@DisplayName("Phát hiện học sinh nói từ tiếng Anh Hello dù Whisper/STT trả language=zh -> WRONG_LANGUAGE và 0 điểm")
	void testSpokenEnglishEvenWhenLanguageHeaderIsChineseDetectedAsWrongLanguage() {
		PronunciationAssessmentResult result = provider.evaluateTranscribedSpeech(
				"你好", "Hello.", "zh"
		);

		assertEquals("WRONG_LANGUAGE", result.feedbackCode());
		assertEquals(0.0, result.overallScore());
		assertEquals(0.0, result.accuracyScore());
		assertEquals(0.0, result.fluencyScore());
		assertEquals(0.0, result.completenessScore());
		assertEquals("Hello.", result.recognizedText());
		assertTrue(result.feedbackMessage().contains("tiếng Anh") || result.feedbackMessage().contains("Hello"));
	}

	@Test
	@DisplayName("Phát hiện học sinh đọc một từ tiếng Trung khác hoàn toàn -> MISMATCH và điểm thấp")
	void testSpokenDifferentChineseWordDetectedAsMismatch() {
		PronunciationAssessmentResult result = provider.evaluateTranscribedSpeech(
				"你好", "谢谢", "chinese"
		);

		assertEquals("MISMATCH", result.feedbackCode());
		assertEquals(15.0, result.overallScore());
		assertEquals("谢谢", result.recognizedText());
		assertTrue(result.feedbackMessage().contains("không khớp"));
	}

	@Test
	@DisplayName("Học sinh đọc chuẩn xác từ tiếng Trung mẫu -> EXCELLENT và điểm cao (>90)")
	void testSpokenCorrectChineseWordHighScores() {
		PronunciationAssessmentResult result = provider.evaluateTranscribedSpeech(
				"你好", "你好！", "chinese"
		);

		assertEquals("EXCELLENT", result.feedbackCode());
		assertTrue(result.overallScore() >= 90.0);
		assertEquals("你好！", result.recognizedText());
		assertTrue(result.feedbackMessage().contains("rất tốt"));
	}

	@Test
	@DisplayName("Học sinh đọc câu dài đúng một phần -> tính điểm độ hoàn thiện và chính xác tương ứng")
	void testSpokenPartialSentence() {
		PronunciationAssessmentResult result = provider.evaluateTranscribedSpeech(
				"我是学生", "我是", "chinese"
		);

		assertNotNull(result.feedbackCode());
		assertTrue(result.overallScore() >= 40.0 && result.overallScore() <= 85.0);
		assertTrue(result.completenessScore() >= 50.0);
	}

	@Test
	@DisplayName("Trường hợp không nhận diện được âm thanh hoặc chuỗi rỗng -> điểm thấp")
	void testEmptyOrNoSpeech() {
		PronunciationAssessmentResult result = provider.evaluateTranscribedSpeech(
				"你好", "", "chinese"
		);

		assertEquals("NEEDS_PRACTICE", result.feedbackCode());
		assertEquals(10.0, result.overallScore());
	}

	@Test
	@DisplayName("Tự động nhận diện khóa Google Gemini (AQ.*) và fallback an toàn khi gặp sự cố mạng")
	void testAutoDetectionForGoogleKeyAndFallback() {
		ConfiguredSpeechAssessmentProvider googleProvider = new ConfiguredSpeechAssessmentProvider(
				"auto", "AQ.dummyGoogleKey123", "", "whisper-1", "gemini-3.1-flash-lite",
				"https://generativelanguage.googleapis.com/v1beta", "", "", 1000
		);

		PronunciationAssessmentResult result = googleProvider.assess(
				"你好", new byte[]{0, 1, 2, 3}, "audio/webm", "你好"
		);

		assertNotNull(result);
		assertEquals("EXCELLENT", result.feedbackCode());
		assertTrue(result.overallScore() >= 90.0);
	}

	@Test
	@DisplayName("Tự động nhận diện khóa Groq Whisper (gsk_*) và fallback an toàn khi gặp sự cố mạng")
	void testAutoDetectionForGroqKeyAndFallback() {
		ConfiguredSpeechAssessmentProvider groqProvider = new ConfiguredSpeechAssessmentProvider(
				"auto", "gsk_dummyGroqKey123", "", "", "gemini-3.1-flash-lite",
				"https://generativelanguage.googleapis.com/v1beta", "", "", 1000
		);

		PronunciationAssessmentResult result = groqProvider.assess(
				"你好", new byte[]{0, 1, 2, 3}, "audio/webm", "你好"
		);

		assertNotNull(result);
		assertEquals("EXCELLENT", result.feedbackCode());
		assertTrue(result.overallScore() >= 90.0);
	}
}
