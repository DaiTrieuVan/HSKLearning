package com.hsk.exercise.service;

import com.hsk.exercise.dto.hsk30.Hsk30TemplateSummaryDto;
import com.hsk.exercise.dto.hsk30.Hsk30TemplateSummaryDto.TemplatePartSummary;
import com.hsk.exercise.dto.hsk30.Hsk30TemplateSummaryDto.TemplateSectionSummary;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

/**
 * Kho cấu trúc khung đề thi chuẩn HSK (dễ dàng mở rộng thêm HSK 2, 3, 4... sau này).
 */
public final class HskExamTemplateBlueprint {

	private HskExamTemplateBlueprint() {
	}

	public record ExamBlueprint(
			int hskLevel,
			String hskStandard,
			String label,
			String defaultDescription,
			int timeLimitMinutes,
			BigDecimal totalPoints,
			BigDecimal passingScore,
			BigDecimal pointsPerQuestion,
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
			boolean hasAudio,
			int optionCount,
			boolean optionHasImage,
			int sharedPoolSize,
			String sharedPoolType,
			boolean hasOptionalPassage
	) {}

	private static final ExamBlueprint HSK_1_BLUEPRINT = new ExamBlueprint(
			1,
			"HSK_3_0",
			"HSK 1 · Chuẩn 3.0 (40 câu · 40 phút)",
			"Đề thi thử chuẩn HSK 1 bản 3.0 gồm 2 kỹ năng Nghe (20 câu ~12 phút) và Đọc (20 câu · 20 phút), tổng 40 câu / 200 điểm, không có bài Nói.",
			40,
			BigDecimal.valueOf(200.00),
			BigDecimal.valueOf(120.00),
			BigDecimal.valueOf(5.00),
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
											1, 5, true, 3, true, 0, "NONE", false
									),
									new PartBlueprint(
											2,
											"Phần 2 (Câu 6–10)",
											"听问句或句子，选择恰当的应答 (Nghe 1 câu hỏi hoặc câu nói, chọn câu đáp phù hợp trong 3 đáp án A/B/C)",
											"Nghe câu hỏi/câu nói, chọn câu đáp trong 3 đáp án",
											"LISTEN_MCQ_3",
											6, 5, true, 3, false, 0, "NONE", false
									),
									new PartBlueprint(
											3,
											"Phần 3 (Câu 11–15)",
											"听简短对话，从A–F六幅图中选出相符的图片 (Nghe hội thoại ngắn, chọn tranh phù hợp trong 6 tranh A–F)",
											"Nghe hội thoại ngắn, chọn tranh trong 6 tranh (A–F)",
											"LISTEN_IMAGE_MATCH",
											11, 5, true, 0, false, 6, "IMAGE", false
									),
									new PartBlueprint(
											4,
											"Phần 4 (Câu 16–20)",
											"听简短话语和问题，选择正确答案 (Nghe đoạn nói ngắn kèm câu hỏi, chọn 1 trong 3 đáp án A/B/C)",
											"Nghe đoạn nói ngắn kèm câu hỏi, chọn 1 trong 3 đáp án",
											"LISTEN_COMPREHENSION",
											16, 5, true, 3, false, 0, "NONE", false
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
											21, 5, false, 0, false, 6, "IMAGE", false
									),
									new PartBlueprint(
											2,
											"Phần 2 (Câu 26–30)",
											"阅读问句，从A–F中选出最恰当的答句 (Ghép câu hỏi với câu trả lời A–F)",
											"Ghép câu hỏi với câu trả lời (A–F)",
											"READ_QA_MATCH",
											26, 5, false, 0, false, 6, "TEXT", false
									),
									new PartBlueprint(
											3,
											"Phần 3 (Câu 31–35)",
											"选词填空，从A–F词库中选择合适的词语 (Chọn từ điền chỗ trống từ kho 6 từ A–F)",
											"Chọn từ điền chỗ trống (A–F)",
											"READ_WORD_BANK",
											31, 5, false, 0, false, 6, "WORD", false
									),
									new PartBlueprint(
											4,
											"Phần 4 (Câu 36–40)",
											"阅读短句或短文，选择正确答案 (Đọc 1–2 câu, chọn 1 trong 3 đáp án A/B/C)",
											"Đọc 1–2 câu, chọn 1 trong 3 đáp án",
											"READ_COMPREHENSION",
											36, 5, false, 3, false, 0, "NONE", true
									)
							)
					)
			)
	);

	private static final List<ExamBlueprint> ALL_BLUEPRINTS = List.of(HSK_1_BLUEPRINT);

	public static List<ExamBlueprint> getAllBlueprints() {
		return ALL_BLUEPRINTS;
	}

	public static Optional<ExamBlueprint> findByLevel(int hskLevel) {
		return ALL_BLUEPRINTS.stream()
				.filter(bp -> bp.hskLevel() == hskLevel)
				.findFirst();
	}
}
