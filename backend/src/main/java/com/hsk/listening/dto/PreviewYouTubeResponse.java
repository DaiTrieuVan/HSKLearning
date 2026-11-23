package com.hsk.listening.dto;

public record PreviewYouTubeResponse(
		String youtubeVideoId,
		String title,
		String thumbnailUrl,
		String authorName
) {}

