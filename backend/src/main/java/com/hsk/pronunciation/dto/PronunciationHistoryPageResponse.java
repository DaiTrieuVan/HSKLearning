package com.hsk.pronunciation.dto;

import java.util.List;

/**
 * Phản hồi phân trang lịch sử luyện phát âm của học sinh (HTT-10-CN-003).
 */
public record PronunciationHistoryPageResponse(
		List<PronunciationHistoryItemResponse> items,
		int page,
		int size,
		long totalElements,
		int totalPages,
		boolean hasNext,
		boolean hasPrevious
) {
}

