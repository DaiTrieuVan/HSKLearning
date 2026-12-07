package com.hsk.exercise.dto.hsk30;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

/**
 * Kết quả phân tích file Excel (.xlsx) nhập nhanh đề thi chuẩn HSK 3.0.
 */
public record Hsk30ExcelImportPreviewDto(
		List<ParsedQuestionRow> questions,
		Map<String, List<ParsedSharedOptionRow>> sharedPools,
		List<String> warnings
) {
	public record ParsedQuestionRow(
			int questionNumber,
			String partLabel,
			String content,
			String pinyin,
			String optionA,
			String optionB,
			String optionC,
			String optionD,
			String correctKey,
			String correctText,
			String explanation,
			BigDecimal points,
			String audioFileName,
			String imageAFileName,
			String imageBFileName,
			String imageCFileName
	) {
		public ParsedQuestionRow(
				int questionNumber,
				String partLabel,
				String content,
				String pinyin,
				String optionA,
				String optionB,
				String optionC,
				String correctKey,
				String correctText,
				String explanation,
				BigDecimal points,
				String audioFileName,
				String imageAFileName,
				String imageBFileName,
				String imageCFileName
		) {
			this(questionNumber, partLabel, content, pinyin, optionA, optionB, optionC, null, correctKey, correctText, explanation, points, audioFileName, imageAFileName, imageBFileName, imageCFileName);
		}

		public ParsedQuestionRow(
				int questionNumber,
				String partLabel,
				String content,
				String pinyin,
				String optionA,
				String optionB,
				String optionC,
				String correctKey,
				String explanation,
				BigDecimal points,
				String audioFileName,
				String imageAFileName,
				String imageBFileName,
				String imageCFileName
		) {
			this(questionNumber, partLabel, content, pinyin, optionA, optionB, optionC, null, correctKey, null, explanation, points, audioFileName, imageAFileName, imageBFileName, imageCFileName);
		}
	}

	public record ParsedSharedOptionRow(
			String formatCode,
			String key,
			String content,
			String pinyin,
			String imageFileName
	) {}
}
