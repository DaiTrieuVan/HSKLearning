package com.hsk.listening.dto;

import java.util.List;

public record ListeningVideoDetailResponse(
		Long id,
		String youtubeVideoId,
		String title,
		String description,
		String thumbnailUrl,
		int hskLevel,
		String category,
		String categoryLabel,
		int durationSeconds,
		String visibility,
		long playCount,
		boolean isOwner,
		List<Long> completedCueIds,
		int lastCueIndex,
		boolean isCompleted,
		List<ListeningVideoCueDto> cues
) {}

