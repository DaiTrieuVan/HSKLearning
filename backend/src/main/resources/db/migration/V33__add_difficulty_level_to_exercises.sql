-- V33__add_difficulty_level_to_exercises.sql
-- Phân loại 3 cấp độ độ khó đề thi chuẩn HSK 3.0: BASIC (Cơ bản), STANDARD (Chuẩn thi thật), ADVANCED (Nâng cao)

ALTER TABLE exercises
    ADD COLUMN difficulty_level VARCHAR(20) NOT NULL DEFAULT 'STANDARD' AFTER hsk_standard,
    ADD INDEX idx_exercises_difficulty (difficulty_level);
