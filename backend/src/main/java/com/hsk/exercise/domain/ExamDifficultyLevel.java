package com.hsk.exercise.domain;

/**
 * Mức độ khó của đề thi chuẩn HSK 3.0:
 * - BASIC: Cơ bản (Làm quen cấu trúc đề, ít bẫy nhiễu)
 * - STANDARD: Chuẩn thi thật (Mặc định — sát độ khó đề thi chính thức CTI)
 * - ADVANCED: Nâng cao (Tăng bẫy đổi ý/phủ định, ngữ liệu dài, săn điểm cao)
 */
public enum ExamDifficultyLevel {
	BASIC,
	STANDARD,
	ADVANCED
}
