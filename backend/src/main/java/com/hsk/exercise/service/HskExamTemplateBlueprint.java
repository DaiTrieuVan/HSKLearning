package com.hsk.exercise.service;

import com.hsk.exercise.dto.hsk30.Hsk30TemplateSummaryDto;
import com.hsk.exercise.dto.hsk30.Hsk30TemplateSummaryDto.TemplatePartSummary;
import com.hsk.exercise.dto.hsk30.Hsk30TemplateSummaryDto.TemplateSectionSummary;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

/**
 * Kho cấu trúc khung đề thi chuẩn HSK 3.0 (HSK 1, HSK 2, và dễ dàng mở rộng HSK 3, 4... sau này).
 */
public final class HskExamTemplateBlueprint {

	public static final String FORMAT_WRITE_HANZI_FILL = "WRITE_HANZI_FILL";
	public static final String FORMAT_WRITE_HANZI_CONTEXT = "WRITE_HANZI_CONTEXT";
	public static final String FORMAT_WRITE_SENTENCE_MAKE = "WRITE_SENTENCE_MAKE";
	public static final String FORMAT_SPEAK_REPEAT = "SPEAK_REPEAT";
	public static final String FORMAT_SPEAK_PICTURE_DESC = "SPEAK_PICTURE_DESC";
	public static final String FORMAT_SPEAK_OPEN_RESPONSE = "SPEAK_OPEN_RESPONSE";

	private HskExamTemplateBlueprint() {
	}

	public static boolean isWritingFormat(String formatCode) {
		return formatCode != null && formatCode.toUpperCase().startsWith("WRITE_");
	}

	public static boolean isSentenceWritingFormat(String formatCode) {
		return FORMAT_WRITE_SENTENCE_MAKE.equalsIgnoreCase(formatCode);
	}

	public static boolean isSpeakingFormat(String formatCode) {
		return formatCode != null && formatCode.toUpperCase().startsWith("SPEAK_");
	}

	public static boolean isOpenSpeakingFormat(String formatCode) {
		return FORMAT_SPEAK_PICTURE_DESC.equalsIgnoreCase(formatCode)
				|| FORMAT_SPEAK_OPEN_RESPONSE.equalsIgnoreCase(formatCode);
	}

	public record ExamBlueprint(
			int hskLevel,
			String hskStandard,
			String label,
			String defaultDescription,
			int timeLimitMinutes,
			BigDecimal totalPoints,
			BigDecimal passingScore,
			boolean hasSampleContent,
			List<SectionBlueprint> sections
	) {
		public int totalQuestions() {
			return sections.stream()
					.flatMap(s -> s.parts().stream())
					.mapToInt(PartBlueprint::questionCount)
					.sum();
		}

		public Hsk30TemplateSummaryDto toSummaryDto() {
			List<TemplateSectionSummary> secSummaries = sections.stream()
					.map(sec -> new TemplateSectionSummary(
							sec.name(),
							sec.parts().stream().mapToInt(PartBlueprint::questionCount).sum(),
							sec.recommendedMinutes(),
							sec.parts().stream()
									.map(p -> new TemplatePartSummary(
											p.partNumber(),
											p.title(),
											p.formatCode(),
											p.startQuestionNumber() + "–" + (p.startQuestionNumber() + p.questionCount() - 1),
											p.shortDescription()
									))
									.toList()
					))
					.toList();
			return new Hsk30TemplateSummaryDto(
					hskLevel,
					hskStandard,
					label,
					defaultDescription,
					timeLimitMinutes,
					totalPoints,
					passingScore,
					totalQuestions(),
					hasSampleContent,
					secSummaries
			);
		}
	}

	public record SectionBlueprint(
			int sortOrder,
			String name,
			int recommendedMinutes,
			List<PartBlueprint> parts
	) {}

	public record PartBlueprint(
			int partNumber,
			String title,
			String instruction,
			String shortDescription,
			String formatCode,
			int startQuestionNumber,
			int questionCount,
			BigDecimal pointsPerQuestion,
			boolean hasAudio,
			int optionCount,
			boolean optionHasImage,
			int sharedPoolSize,
			String sharedPoolType,
			boolean hasOptionalPassage,
			int prepSeconds,
			int speakSeconds
	) {
		public PartBlueprint(
				int partNumber,
				String title,
				String instruction,
				String shortDescription,
				String formatCode,
				int startQuestionNumber,
				int questionCount,
				BigDecimal pointsPerQuestion,
				boolean hasAudio,
				int optionCount,
				boolean optionHasImage,
				int sharedPoolSize,
				String sharedPoolType,
				boolean hasOptionalPassage
		) {
			this(
					partNumber, title, instruction, shortDescription, formatCode,
					startQuestionNumber, questionCount, pointsPerQuestion,
					hasAudio, optionCount, optionHasImage, sharedPoolSize, sharedPoolType, hasOptionalPassage,
					0, 0
			);
		}
	}

	private static final BigDecimal PTS_5 = BigDecimal.valueOf(5.00);
	private static final BigDecimal PTS_6 = BigDecimal.valueOf(6.00);
	private static final BigDecimal PTS_4 = BigDecimal.valueOf(4.00);
	private static final BigDecimal PTS_3_33 = BigDecimal.valueOf(3.33);
	private static final BigDecimal PTS_3_34 = BigDecimal.valueOf(3.34);
	private static final BigDecimal PTS_10 = BigDecimal.valueOf(10.00);
	private static final BigDecimal PTS_15 = BigDecimal.valueOf(15.00);

	private static final ExamBlueprint HSK_1_BLUEPRINT = new ExamBlueprint(
			1,
			"HSK_3_0",
			"HSK 1 · Chuẩn 3.0 (40 câu · 40 phút)",
			"Đề thi thử chuẩn HSK 1 bản 3.0 gồm 2 kỹ năng Nghe (20 câu ~12 phút) và Đọc (20 câu · 20 phút), tổng 40 câu / 200 điểm, không có bài Nói.",
			40,
			BigDecimal.valueOf(200.00),
			BigDecimal.valueOf(120.00),
			true,
			List.of(
					new SectionBlueprint(
							1,
							"听力 - Phần Nghe",
							12,
							List.of(
									new PartBlueprint(
											1,
											"Phần 1 (Câu 1–5)",
											"听录音，选出与所听内容相符的图片 (Nghe rồi chọn 1 trong 3 tranh A/B/C)",
											"Nghe rồi chọn 1 trong 3 tranh",
											"LISTEN_IMAGE_3",
											1, 5, PTS_5, true, 3, true, 0, "NONE", false
									),
									new PartBlueprint(
											2,
											"Phần 2 (Câu 6–10)",
											"听问句或句子，选择恰当的应答 (Nghe 1 câu hỏi hoặc câu nói, chọn câu đáp phù hợp trong 3 đáp án A/B/C)",
											"Nghe câu hỏi/câu nói, chọn câu đáp trong 3 đáp án",
											"LISTEN_MCQ_3",
											6, 5, PTS_5, true, 3, false, 0, "NONE", false
									),
									new PartBlueprint(
											3,
											"Phần 3 (Câu 11–15)",
											"听简短对话，从A–F六幅图中选出相符的图片 (Nghe hội thoại ngắn, chọn tranh phù hợp trong 6 tranh A–F)",
											"Nghe hội thoại ngắn, chọn tranh trong 6 tranh (A–F)",
											"LISTEN_IMAGE_MATCH",
											11, 5, PTS_5, true, 0, false, 6, "IMAGE", false
									),
									new PartBlueprint(
											4,
											"Phần 4 (Câu 16–20)",
											"听简短话语和问题，选择正确答案 (Nghe đoạn nói ngắn kèm câu hỏi, chọn 1 trong 3 đáp án A/B/C)",
											"Nghe đoạn nói ngắn kèm câu hỏi, chọn 1 trong 3 đáp án",
											"LISTEN_COMPREHENSION",
											16, 5, PTS_5, true, 3, false, 0, "NONE", false
									)
							)
					),
					new SectionBlueprint(
							2,
							"阅读 - Phần Đọc",
							20,
							List.of(
									new PartBlueprint(
											1,
											"Phần 1 (Câu 21–25)",
											"阅读句子，从A–F六幅图中选出对应的图片 (Ghép câu với tranh trong 6 tranh A–F)",
											"Ghép câu với tranh (A–F)",
											"READ_IMAGE_MATCH",
											21, 5, PTS_5, false, 0, false, 6, "IMAGE", false
									),
									new PartBlueprint(
											2,
											"Phần 2 (Câu 26–30)",
											"阅读问句，从A–F中选出最恰当的答句 (Ghép câu hỏi với câu trả lời A–F)",
											"Ghép câu hỏi với câu trả lời (A–F)",
											"READ_QA_MATCH",
											26, 5, PTS_5, false, 0, false, 6, "TEXT", false
									),
									new PartBlueprint(
											3,
											"Phần 3 (Câu 31–35)",
											"选词填空，从A–F词库中选择合适的词语 (Chọn từ điền chỗ trống từ kho 6 từ A–F)",
											"Chọn từ điền chỗ trống (A–F)",
											"READ_WORD_BANK",
											31, 5, PTS_5, false, 0, false, 6, "WORD", false
									),
									new PartBlueprint(
											4,
											"Phần 4 (Câu 36–40)",
											"阅读短句或短文，选择正确答案 (Đọc 1–2 câu, chọn 1 trong 3 đáp án A/B/C)",
											"Đọc 1–2 câu, chọn 1 trong 3 đáp án",
											"READ_COMPREHENSION",
											36, 5, PTS_5, false, 3, false, 0, "NONE", true
									)
							)
					)
			)
	);

	private static final ExamBlueprint HSK_2_BLUEPRINT = new ExamBlueprint(
			2,
			"HSK_3_0",
			"HSK 2 · Chuẩn 3.0 (60 câu · 60 phút)",
			"Đề thi thử chuẩn HSK 2 bản 3.0 gồm 3 kỹ năng: Nghe (25 câu · ~17 phút · 100đ), Đọc (25 câu · 25 phút · 100đ) và Viết (10 câu · 10 phút · 100đ). Tổng 60 câu / 300 điểm, điểm đạt từ 180 điểm.",
			60,
			BigDecimal.valueOf(300.00),
			BigDecimal.valueOf(180.00),
			false,
			List.of(
					new SectionBlueprint(
							1,
							"听力 - Phần Nghe",
							17,
							List.of(
									new PartBlueprint(
											1,
											"Phần 1 (Câu 1–5)",
											"听录音，选出与所听内容相符的图片 (Nghe rồi chọn 1 trong 3 tranh A/B/C)",
											"Nghe rồi chọn 1 trong 3 tranh",
											"LISTEN_IMAGE_3",
											1, 5, PTS_4, true, 3, true, 0, "NONE", false
									),
									new PartBlueprint(
											2,
											"Phần 2 (Câu 6–10)",
											"听问句或句子，选择恰当的应答 (Nghe câu hỏi hoặc câu nói, chọn câu đáp phù hợp trong 3 đáp án A/B/C)",
											"Nghe câu hỏi/câu nói, chọn câu đáp A/B/C",
											"LISTEN_MCQ_3",
											6, 5, PTS_4, true, 3, false, 0, "NONE", false
									),
									new PartBlueprint(
											3,
											"Phần 3 (Câu 11–15)",
											"听简短对话，从A–F六幅图中选出相符的图片 (Nghe hội thoại ngắn, chọn tranh phù hợp trong 6 tranh A–F)",
											"Nghe hội thoại ngắn, chọn tranh trong 6 tranh (A–F)",
											"LISTEN_IMAGE_MATCH",
											11, 5, PTS_4, true, 0, false, 6, "IMAGE", false
									),
									new PartBlueprint(
											4,
											"Phần 4 (Câu 16–25)",
											"听简短对话和问题，选择正确答案 (Nghe hội thoại ngắn kèm câu hỏi, chọn 1 trong 3 đáp án A/B/C)",
											"Nghe hội thoại kèm câu hỏi, chọn A/B/C (10 câu)",
											"LISTEN_COMPREHENSION",
											16, 10, PTS_4, true, 3, false, 0, "NONE", false
									)
							)
					),
					new SectionBlueprint(
							2,
							"阅读 - Phần Đọc",
							25,
							List.of(
									new PartBlueprint(
											1,
											"Phần 1 (Câu 26–30)",
											"阅读句子，从A–F六幅图中选出对应的图片 (Ghép câu với tranh trong 6 tranh A–F)",
											"Ghép câu với tranh (A–F)",
											"READ_IMAGE_MATCH",
											26, 5, PTS_4, false, 0, false, 6, "IMAGE", false
									),
									new PartBlueprint(
											2,
											"Phần 2 (Câu 31–35)",
											"阅读问句，从A–F中选出最恰当的答句 (Ghép câu hỏi với câu trả lời A–F)",
											"Ghép câu hỏi với câu trả lời (A–F)",
											"READ_QA_MATCH",
											31, 5, PTS_4, false, 0, false, 6, "TEXT", false
									),
									new PartBlueprint(
											3,
											"Phần 3 (Câu 36–40)",
											"选词填空，从A–F词库中选择合适的词语 (Chọn từ điền chỗ trống từ kho 6 từ A–F)",
											"Chọn từ điền chỗ trống (A–F)",
											"READ_WORD_BANK",
											36, 5, PTS_4, false, 0, false, 6, "WORD", false
									),
									new PartBlueprint(
											4,
											"Phần 4 (Câu 41–50)",
											"阅读短句或短文，选择正确答案 (Đọc câu hoặc đoạn văn ngắn, chọn 1 trong 3 đáp án A/B/C)",
											"Đọc hiểu ngắn, chọn A/B/C (10 câu)",
											"READ_COMPREHENSION",
											41, 10, PTS_4, false, 3, false, 0, "NONE", true
									)
							)
					),
					new SectionBlueprint(
							3,
							"书写 - Phần Viết",
							10,
							List.of(
									new PartBlueprint(
											1,
											"Phần 1 (Câu 51–55)",
											"根据句意填写汉字 (Đọc câu và điền chữ Hán còn thiếu vào chỗ trống; Pinyin gợi ý là tùy chọn)",
											"Điền chữ Hán vào chỗ trống",
											FORMAT_WRITE_HANZI_FILL,
											51, 5, PTS_10, false, 0, false, 0, "NONE", false
									),
									new PartBlueprint(
											2,
											"Phần 2 (Câu 56–60)",
											"根据拼音和语境填写汉字 (Đọc câu kèm Pinyin và ngữ cảnh, viết chữ Hán còn thiếu vào chỗ trống)",
											"Viết chữ Hán theo Pinyin và ngữ cảnh",
											FORMAT_WRITE_HANZI_CONTEXT,
											56, 5, PTS_10, false, 0, false, 0, "NONE", false
									)
							)
					)
			)
	);

	private static final ExamBlueprint HSK_3_BLUEPRINT = new ExamBlueprint(
			3,
			"HSK_3_0",
			"HSK 3 · Chuẩn 3.0 (70 câu · 73 phút)",
			"Đề thi thử chuẩn HSK 3 bản 3.0 (Phần thi viết) gồm 3 kỹ năng: Nghe (30 câu · ~23 phút · 100đ), Đọc (30 câu · 30 phút · 100đ) và Viết (10 câu · 20 phút · 100đ, gồm điền chữ theo Pinyin và đặt câu với từ cho sẵn). Tổng 70 câu / 300 điểm, điểm đạt từ 180 điểm.",
			73,
			BigDecimal.valueOf(300.00),
			BigDecimal.valueOf(180.00),
			false,
			List.of(
					new SectionBlueprint(
							1,
							"听力 - Phần Nghe",
							23,
							List.of(
									new PartBlueprint(
											1,
											"Phần 1A (Câu 1–5)",
											"听简短对话，从A–F六幅图中选出相符的图片 (Nghe hội thoại ngắn, chọn tranh phù hợp trong 6 tranh A–F)",
											"Nghe hội thoại ngắn, chọn tranh A–F (Nhóm 1)",
											"LISTEN_IMAGE_MATCH",
											1, 5, PTS_3_33, true, 0, false, 6, "IMAGE", false
									),
									new PartBlueprint(
											2,
											"Phần 1B (Câu 6–10)",
											"听简短对话，从A–F六幅图中选出相符的图片 (Nghe hội thoại ngắn, chọn tranh phù hợp trong 6 tranh A–F)",
											"Nghe hội thoại ngắn, chọn tranh A–F (Nhóm 2)",
											"LISTEN_IMAGE_MATCH",
											6, 5, PTS_3_33, true, 0, false, 6, "IMAGE", false
									),
									new PartBlueprint(
											3,
											"Phần 2 (Câu 11–20)",
											"听两句话对话和问题，选择正确答案 (Nghe hội thoại 2 lượt lời và câu hỏi, chọn 1 trong 3 đáp án A/B/C)",
											"Nghe hội thoại 2 lượt và câu hỏi, chọn A/B/C (10 câu)",
											"LISTEN_MCQ_3",
											11, 10, PTS_3_33, true, 3, false, 0, "NONE", false
									),
									new PartBlueprint(
											4,
											"Phần 3 (Câu 21–30)",
											"听短文和问题，选择正确答案 (Nghe đoạn nói ngắn và câu hỏi, chọn 1 trong 3 đáp án A/B/C)",
											"Nghe đoạn nói ngắn và câu hỏi, chọn A/B/C (10 câu)",
											"LISTEN_COMPREHENSION",
											21, 10, PTS_3_34, true, 3, false, 0, "NONE", false
									)
							)
					),
					new SectionBlueprint(
							2,
							"阅读 - Phần Đọc",
							30,
							List.of(
									new PartBlueprint(
											1,
											"Phần 1A (Câu 31–35)",
											"阅读句子，从A–F中选出最恰当的对应句 (Ghép câu với câu đáp phù hợp A–F)",
											"Ghép câu với câu đáp A–F (Nhóm 1)",
											"READ_QA_MATCH",
											31, 5, PTS_3_33, false, 0, false, 6, "TEXT", false
									),
									new PartBlueprint(
											2,
											"Phần 1B (Câu 36–40)",
											"阅读句子，从A–F中选出最恰当的对应句 (Ghép câu với câu đáp phù hợp A–F)",
											"Ghép câu với câu đáp A–F (Nhóm 2)",
											"READ_QA_MATCH",
											36, 5, PTS_3_33, false, 0, false, 6, "TEXT", false
									),
									new PartBlueprint(
											3,
											"Phần 2A (Câu 41–45 · Câu đơn)",
											"选词填空（单句），从A–F词库中选择合适的词语 (Chọn từ điền chỗ trống cho câu đơn từ kho 6 từ A–F)",
											"Chọn từ điền chỗ trống câu đơn A–F",
											"READ_WORD_BANK",
											41, 5, PTS_3_33, false, 0, false, 6, "WORD", false
									),
									new PartBlueprint(
											4,
											"Phần 2B (Câu 46–50 · Hội thoại)",
											"选词填空（对话），从A–F词库中选择合适的词语 (Chọn từ điền chỗ trống cho hội thoại từ kho 6 từ A–F)",
											"Chọn từ điền chỗ trống hội thoại A–F",
											"READ_WORD_BANK",
											46, 5, PTS_3_33, false, 0, false, 6, "WORD", false
									),
									new PartBlueprint(
											5,
											"Phần 3 (Câu 51–60)",
											"阅读短文并回答问题，选择正确答案 (Đọc đoạn văn ngắn và trả lời câu hỏi, chọn 1 trong 3 đáp án A/B/C)",
											"Đọc đoạn văn ngắn, chọn A/B/C (10 câu)",
											"READ_COMPREHENSION",
											51, 10, PTS_3_34, false, 3, false, 0, "NONE", true
									)
							)
					),
					new SectionBlueprint(
							3,
							"书写 - Phần Viết",
							20,
							List.of(
									new PartBlueprint(
											1,
											"Phần 1 (Câu 61–65)",
											"根据拼音填写汉字 (Điền chữ Hán theo Pinyin cho sẵn, VD: 咱们一会儿（dǎ）车回家吧 → 打)",
											"Điền chữ Hán theo Pinyin cho sẵn",
											FORMAT_WRITE_HANZI_FILL,
											61, 5, PTS_10, false, 0, false, 0, "NONE", false
									),
									new PartBlueprint(
											2,
											"Phần 2 (Câu 66–70)",
											"用所给词语造句 (Đặt một câu tiếng Trung hoàn chỉnh có sử dụng từ cho sẵn; AI chấm điểm thành phần theo ngữ pháp & ngữ cảnh)",
											"Đặt câu hoàn chỉnh với từ cho sẵn",
											FORMAT_WRITE_SENTENCE_MAKE,
											66, 5, PTS_10, false, 0, false, 0, "NONE", false
									)
							)
					)
			)
	);

	private static final SectionBlueprint HSK_3_SPEAKING_SECTION = new SectionBlueprint(
			4,
			"口语 - Bài Nói cấp 3",
			15,
			List.of(
					new PartBlueprint(
							1,
							"Phần 1 (Câu 71–78 · Nghe & nhắc lại)",
							"听后重复 (Nghe 1 câu tiếng Trung và đọc lặp lại nguyên văn trong 10 giây)",
							"Nghe và nhắc lại nguyên văn (8 câu · 10s/câu)",
							FORMAT_SPEAK_REPEAT,
							71, 8, PTS_5, true, 0, false, 0, "NONE", false,
							0, 10
					),
					new PartBlueprint(
							2,
							"Phần 2 (Câu 79–83 · Nhìn tranh nói)",
							"看图说话 (Quan sát bức ảnh và nói mô tả ngắn trong 15 giây)",
							"Nhìn tranh mô tả ngắn (5 câu · 15s/câu)",
							FORMAT_SPEAK_PICTURE_DESC,
							79, 5, PTS_6, false, 0, false, 0, "NONE", false,
							10, 15
					),
					new PartBlueprint(
							3,
							"Phần 3 (Câu 84–85 · Trả lời câu hỏi mở)",
							"回答问题 (Đọc câu hỏi, chuẩn bị 30 giây và trình bày câu trả lời trong 90 giây)",
							"Trả lời câu hỏi mở (2 câu · 90s/câu)",
							FORMAT_SPEAK_OPEN_RESPONSE,
							84, 2, PTS_15, true, 0, false, 0, "NONE", false,
							30, 90
					)
			)
	);

	private static final ExamBlueprint HSK_3_FULL_BLUEPRINT = new ExamBlueprint(
			3,
			"HSK_3_0",
			"HSK 3 · Chuẩn 3.0 Đầy đủ 4 kỹ năng (85 câu · 98 phút)",
			"Đề thi thử chuẩn HSK 3 bản 3.0 đầy đủ 4 kỹ năng: Nghe (30 câu · ~23p · 100đ), Đọc (30 câu · 30p · 100đ), Viết (10 câu · 20p · 100đ) và Bài Nói cấp 3 (15 câu · ~15p · 100đ). Đạt Thi viết ≥ 180/300 & Đạt Bài Nói ≥ 60/100.",
			98,
			BigDecimal.valueOf(400.00),
			BigDecimal.valueOf(180.00),
			false,
			List.of(
					HSK_3_BLUEPRINT.sections().get(0),
					HSK_3_BLUEPRINT.sections().get(1),
					HSK_3_BLUEPRINT.sections().get(2),
					HSK_3_SPEAKING_SECTION
			)
	);

	private static final List<ExamBlueprint> ALL_BLUEPRINTS = List.of(HSK_1_BLUEPRINT, HSK_2_BLUEPRINT, HSK_3_FULL_BLUEPRINT);

	public static List<ExamBlueprint> getAllBlueprints() {
		return ALL_BLUEPRINTS;
	}

	public static Optional<ExamBlueprint> findByLevel(int hskLevel) {
		return findByLevel(hskLevel, true);
	}

	public static Optional<ExamBlueprint> findByLevel(int hskLevel, boolean includeSpeaking) {
		if (hskLevel == 3) {
			return Optional.of(includeSpeaking ? HSK_3_FULL_BLUEPRINT : HSK_3_BLUEPRINT);
		}
		return ALL_BLUEPRINTS.stream()
				.filter(bp -> bp.hskLevel() == hskLevel)
				.findFirst();
	}
}
