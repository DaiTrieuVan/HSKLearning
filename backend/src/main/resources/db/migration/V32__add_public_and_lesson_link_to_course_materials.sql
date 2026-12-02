-- V32__add_public_and_lesson_link_to_course_materials.sql
-- Mở rộng bảng course_materials hỗ trợ giáo trình công khai trên web (is_public)
-- và liên kết trực tiếp giáo trình PDF/PPTX vào bài học trong Lộ trình HSK (lesson_id).

ALTER TABLE course_materials
    ADD COLUMN is_public BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN lesson_id BIGINT NULL,
    ADD CONSTRAINT fk_cm_lesson FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE SET NULL;

CREATE INDEX idx_cm_public_status_hsk ON course_materials (is_public, status, hsk_level, created_at);
CREATE INDEX idx_cm_lesson_public ON course_materials (lesson_id, is_public, status);
