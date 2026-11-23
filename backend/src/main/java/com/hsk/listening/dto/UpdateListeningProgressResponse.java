package com.hsk.listening.dto;

import java.util.List;

public record UpdateListeningProgressResponse(
		List<Long> completedCueIds,
		int completedCount,
		int totalCues,
		int progressPercent,
		boolean isCompleted,
		int xpAwarded
) {}

