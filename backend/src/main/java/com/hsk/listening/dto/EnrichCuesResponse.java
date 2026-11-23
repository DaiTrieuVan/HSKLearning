package com.hsk.listening.dto;

import java.util.List;

public record EnrichCuesResponse(
		List<CreateListeningVideoRequest.CueInput> cues,
		boolean aiEnriched
) {}

