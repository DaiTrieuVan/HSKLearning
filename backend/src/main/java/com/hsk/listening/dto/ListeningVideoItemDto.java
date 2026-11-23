package com.hsk.listening.dto;

import java.time.Instant;

public record ListeningVideoItemDto(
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
		int cueCount,
		int completedCueCount,
		int progressPercent,
		boolean isOwner,
		Instant createdAt
) {}

