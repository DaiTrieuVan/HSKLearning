package com.hsk.exercise.dto.hsk30;

/**
 * Payload cập nhật một phương án lựa chọn (A/B/C) trong câu hỏi HSK 3.0.
 */
public record UpdateHsk30OptionRequest(
		Long id,
		String label,
		String content,
		String imageUrl
) {
}
