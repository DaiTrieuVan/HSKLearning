package com.hsk.listening.dto;

import java.util.List;

public record ExtractCuesResponse(
		List<CreateListeningVideoRequest.CueInput> cues,
		String source,
		String language,
		boolean aiEnriched,
		Integer durationSeconds,
		String warning
) {}

