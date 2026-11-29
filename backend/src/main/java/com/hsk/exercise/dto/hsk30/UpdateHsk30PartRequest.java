package com.hsk.exercise.dto.hsk30;

import java.util.List;

/**
 * Payload cập nhật một Phần (Part / QuestionGroup) trong đề thi HSK 3.0.
 */
public record UpdateHsk30PartRequest(
		Long groupId,
		String title,
		String instruction,
		List<Hsk30SharedOptionItem> sharedOptions,
		String passage,
		List<UpdateHsk30QuestionRequest> questions
) {
}
