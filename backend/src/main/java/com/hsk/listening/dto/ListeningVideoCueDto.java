package com.hsk.listening.dto;

public record ListeningVideoCueDto(
		Long id,
		int sortOrder,
		int startMs,
		int endMs,
		String hanzi,
		String pinyin,
		String translationVi
) {}

