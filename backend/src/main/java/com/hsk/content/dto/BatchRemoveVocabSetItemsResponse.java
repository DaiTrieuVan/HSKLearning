package com.hsk.content.dto;

public record BatchRemoveVocabSetItemsResponse(
	int removedCount,
	int totalRequested
) {
}
