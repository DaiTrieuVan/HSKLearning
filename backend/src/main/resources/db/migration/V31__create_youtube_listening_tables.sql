-- V31__create_youtube_listening_tables.sql
-- Hệ thống Luyện nghe chép chính tả tương tác qua Video YouTube đồng bộ timestamp từng câu lời thoại

CREATE TABLE IF NOT EXISTS listening_videos (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    owner_id BIGINT NOT NULL,
    youtube_video_id VARCHAR(32) NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT NULL,
    thumbnail_url VARCHAR(500) NULL,
    hsk_level INT NOT NULL DEFAULT 1,
    category VARCHAR(60) NOT NULL DEFAULT 'HSK_3_0',
    duration_seconds INT NOT NULL DEFAULT 0,
    visibility VARCHAR(20) NOT NULL DEFAULT 'PUBLIC',
    play_count BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_lv_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_lv_vis_level_cat (visibility, hsk_level, category),
    INDEX idx_lv_owner_created (owner_id, created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS listening_video_cues (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    video_id BIGINT NOT NULL,
    sort_order INT NOT NULL,
    start_ms INT NOT NULL,
    end_ms INT NOT NULL,
    hanzi VARCHAR(500) NOT NULL,
    pinyin VARCHAR(500) NULL,
    translation_vi VARCHAR(500) NULL,
    CONSTRAINT fk_lvc_video FOREIGN KEY (video_id) REFERENCES listening_videos(id) ON DELETE CASCADE,
    CONSTRAINT uk_lvc_video_order UNIQUE (video_id, sort_order),
    INDEX idx_lvc_video_order (video_id, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS listening_video_progress (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    video_id BIGINT NOT NULL,
    completed_cue_ids_json TEXT NOT NULL,
    completed_count INT NOT NULL DEFAULT 0,
    total_cues INT NOT NULL DEFAULT 0,
    last_cue_index INT NOT NULL DEFAULT 0,
    is_completed BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_lvp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_lvp_video FOREIGN KEY (video_id) REFERENCES listening_videos(id) ON DELETE CASCADE,
    CONSTRAINT uk_lvp_user_video UNIQUE (user_id, video_id),
    INDEX idx_lvp_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

