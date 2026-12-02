package com.hsk.content.service;

import com.hsk.account.domain.UserEntity;
import com.hsk.account.repository.UserRepository;
import com.hsk.classroom.domain.ClassEntity;
import com.hsk.classroom.domain.ClassMemberStatus;
import com.hsk.classroom.repository.ClassMemberRepository;
import com.hsk.classroom.repository.ClassRepository;
import com.hsk.common.api.ApiErrorCode;
import com.hsk.common.api.ApiException;
import com.hsk.content.domain.ClassVocabSetEntity;
import com.hsk.content.domain.ClassVocabSetId;
import com.hsk.content.domain.GrammarExampleEntity;
import com.hsk.content.domain.GrammarPointEntity;
import com.hsk.content.domain.HskLevelEntity;
import com.hsk.content.domain.LessonEntity;
import com.hsk.content.domain.LessonVocabularyEntity;
import com.hsk.content.domain.LessonVocabularyId;
import com.hsk.content.domain.VocabSetEntity;
import com.hsk.content.domain.VocabSetItemEntity;
import com.hsk.content.domain.VocabularyEntity;
import com.hsk.content.dto.BatchAddVocabSetItemsResponse;
import com.hsk.content.dto.BatchRemoveVocabSetItemsResponse;
import com.hsk.content.dto.BatchSaveWordsRequest;
import com.hsk.content.dto.CreateGrammarPointRequest;
import com.hsk.content.dto.CreateHskLevelRequest;
import com.hsk.content.dto.CreateLessonRequest;
import com.hsk.content.dto.CreateVocabSetRequest;
import com.hsk.content.dto.CreateVocabularyRequest;
import com.hsk.content.dto.CreateWordRowDto;
import com.hsk.content.dto.GrammarPointResponse;
import com.hsk.content.dto.HskLevelResponse;
import com.hsk.content.dto.ImportVocabularyResult;
import com.hsk.content.dto.LessonResponse;
import com.hsk.content.dto.LessonStudyResponse;
import com.hsk.content.dto.StudentVocabWordItemDto;
import com.hsk.content.dto.StudentWordsPageResponse;
import com.hsk.content.dto.StudentWordsStatsDto;
import com.hsk.content.dto.UpdateGrammarPointRequest;
import com.hsk.content.dto.UpdateHskLevelRequest;
import com.hsk.content.dto.UpdateLessonRequest;
import com.hsk.content.dto.UpdateVocabularyRequest;
import com.hsk.content.dto.VocabSetResponse;
import com.hsk.content.dto.VocabSetSummaryDto;
import com.hsk.content.dto.VocabularyAudioResponse;
import com.hsk.content.dto.VocabularyResponse;
import com.hsk.content.repository.ClassVocabSetRepository;
import com.hsk.content.repository.GrammarPointRepository;
import com.hsk.content.repository.HskLevelRepository;
import com.hsk.content.repository.LessonRepository;
import com.hsk.content.repository.LessonVocabularyRepository;
import com.hsk.content.repository.VocabFolderRepository;
import com.hsk.content.repository.VocabSetItemRepository;
import com.hsk.content.repository.VocabSetRepository;
import com.hsk.content.repository.VocabularyRepository;
import com.hsk.learning.domain.FlashcardResult;
import com.hsk.learning.domain.VocabLearningEntity;
import com.hsk.learning.domain.VocabLearningId;
import com.hsk.learning.repository.VocabLearningRepository;
import java.util.Map;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

@Service
public class ContentService {

	private static final Logger log = LoggerFactory.getLogger(ContentService.class);
	private static final long MAX_AUDIO_BYTES = 5 * 1024 * 1024; // 5 MB (QTN)
	private static final String UPLOAD_AUDIO_DIR = "uploads/audio";

	private final HskLevelRepository levelRepository;
	private final LessonRepository lessonRepository;
	private final VocabularyRepository vocabularyRepository;
	private final LessonVocabularyRepository lessonVocabularyRepository;
	private final GrammarPointRepository grammarPointRepository;
	private final VocabSetRepository vocabSetRepository;
	private final VocabSetItemRepository vocabSetItemRepository;
	private final ClassVocabSetRepository classVocabSetRepository;
	private final ClassRepository classRepository;
	private final ClassMemberRepository classMemberRepository;
	private final VocabFolderRepository vocabFolderRepository;
	private final VocabLearningRepository vocabLearningRepository;
	private final UserRepository userRepository;

	public ContentService(
			HskLevelRepository levelRepository,
			LessonRepository lessonRepository,
			VocabularyRepository vocabularyRepository,
			LessonVocabularyRepository lessonVocabularyRepository,
			GrammarPointRepository grammarPointRepository,
			VocabSetRepository vocabSetRepository,
			VocabSetItemRepository vocabSetItemRepository,
			ClassVocabSetRepository classVocabSetRepository,
			ClassRepository classRepository,
			ClassMemberRepository classMemberRepository,
			VocabFolderRepository vocabFolderRepository,
			VocabLearningRepository vocabLearningRepository,
			UserRepository userRepository) {
		this.levelRepository = levelRepository;
		this.lessonRepository = lessonRepository;
		this.vocabularyRepository = vocabularyRepository;
		this.lessonVocabularyRepository = lessonVocabularyRepository;
		this.grammarPointRepository = grammarPointRepository;
		this.vocabSetRepository = vocabSetRepository;
		this.vocabSetItemRepository = vocabSetItemRepository;
		this.classVocabSetRepository = classVocabSetRepository;
		this.classRepository = classRepository;
		this.classMemberRepository = classMemberRepository;
		this.vocabFolderRepository = vocabFolderRepository;
		this.vocabLearningRepository = vocabLearningRepository;
		this.userRepository = userRepository;
	}

	// ==================== 1. HSK LEVELS ====================

	@Transactional(readOnly = true)
	public List<HskLevelResponse> getLevels(boolean includeHidden) {
		List<HskLevelEntity> levels = includeHidden
			? levelRepository.findAllByOrderByLevelNumberAsc()
			: levelRepository.findAllByHiddenFalseOrderByLevelNumberAsc();
		return levels.stream().map(HskLevelResponse::fromEntity).toList();
	}

	@Transactional(readOnly = true)
	public HskLevelResponse getLevelById(Long id) {
		HskLevelEntity entity = levelRepository.findById(id)
			.orElseThrow(() -> new ApiException(ApiErrorCode.HSK_LEVEL_NOT_FOUND));
		return HskLevelResponse.fromEntity(entity);
	}

	@Transactional
	public HskLevelResponse createLevel(CreateHskLevelRequest req) {
		String normalizedCode = req.code().trim().toUpperCase().replaceAll("\\s+", "_");
		String normalizedTitle = req.title().trim();

		if (levelRepository.findByCodeIgnoreCase(normalizedCode).isPresent()) {
			throw new ApiException(ApiErrorCode.RESOURCE_ALREADY_EXISTS, "Mã cấp độ HSK đã tồn tại");
		}
		if (levelRepository.findByLevelNumber(req.levelNumber()).isPresent()) {
			throw new ApiException(ApiErrorCode.RESOURCE_ALREADY_EXISTS, "Thứ tự cấp độ HSK đã tồn tại");
		}
		if (levelRepository.findByTitleIgnoreCase(normalizedTitle).isPresent()) {
			throw new ApiException(ApiErrorCode.RESOURCE_ALREADY_EXISTS, "Tên cấp độ HSK đã tồn tại");
		}

		String description = req.description() != null && !req.description().isBlank() ? req.description().trim() : null;
		HskLevelEntity entity = new HskLevelEntity(
			normalizedCode,
			normalizedTitle,
			req.levelNumber(),
			description,
			req.targetVocabCount() != null ? req.targetVocabCount() : 150
		);
		return HskLevelResponse.fromEntity(levelRepository.save(entity));
	}

	@Transactional
	public HskLevelResponse updateLevel(Long id, UpdateHskLevelRequest req) {
		HskLevelEntity entity = levelRepository.findById(id)
			.orElseThrow(() -> new ApiException(ApiErrorCode.HSK_LEVEL_NOT_FOUND));

		if (req.title() != null && !req.title().isBlank()) {
			String normalizedTitle = req.title().trim();
			levelRepository.findByTitleIgnoreCase(normalizedTitle).ifPresent(existing -> {
				if (!existing.getId().equals(id)) {
					throw new ApiException(ApiErrorCode.RESOURCE_ALREADY_EXISTS, "Tên cấp độ HSK đã tồn tại");
				}
			});
			entity.setTitle(normalizedTitle);
		}
		if (req.levelNumber() != null && !req.levelNumber().equals(entity.getLevelNumber())) {
			levelRepository.findByLevelNumber(req.levelNumber()).ifPresent(existing -> {
				if (!existing.getId().equals(id)) {
					throw new ApiException(ApiErrorCode.RESOURCE_ALREADY_EXISTS, "Thứ tự cấp độ HSK đã tồn tại");
				}
			});
			entity.setLevelNumber(req.levelNumber());
		}
		if (req.description() != null) {
			entity.setDescription(req.description().isBlank() ? null : req.description().trim());
		}
		if (req.targetVocabCount() != null) {
			entity.setTargetVocabCount(req.targetVocabCount());
		}
		if (req.hidden() != null) {
			entity.setHidden(req.hidden());
		}
		return HskLevelResponse.fromEntity(levelRepository.save(entity));
	}

	@Transactional
	public HskLevelResponse updateLevelVisibility(Long id, boolean hidden) {
		HskLevelEntity entity = levelRepository.findById(id)
			.orElseThrow(() -> new ApiException(ApiErrorCode.HSK_LEVEL_NOT_FOUND));
		entity.setHidden(hidden);
		return HskLevelResponse.fromEntity(levelRepository.save(entity));
	}

	// ==================== 2. LESSONS ====================

	@Transactional(readOnly = true)
	public List<LessonResponse> getLessonsByLevel(Long levelId, boolean includeHidden) {
		List<LessonEntity> lessons = includeHidden
			? lessonRepository.findAllByHskLevelIdOrderBySortOrderAsc(levelId)
			: lessonRepository.findAllByHskLevelIdAndHiddenFalseOrderBySortOrderAsc(levelId);
		if (lessons.isEmpty()) {
			return List.of();
		}

		List<Long> lessonIds = lessons.stream().map(LessonEntity::getId).toList();
		Map<Long, Integer> vocabCountMap = new LinkedHashMap<>();
		for (Object[] row : lessonVocabularyRepository.countByLessonIds(lessonIds)) {
			vocabCountMap.put(((Number) row[0]).longValue(), ((Number) row[1]).intValue());
		}
		Map<Long, Integer> grammarCountMap = new LinkedHashMap<>();
		for (Object[] row : grammarPointRepository.countByLessonIds(lessonIds)) {
			grammarCountMap.put(((Number) row[0]).longValue(), ((Number) row[1]).intValue());
		}

		return lessons.stream()
			.map(l -> LessonResponse.fromEntity(
				l,
				vocabCountMap.getOrDefault(l.getId(), 0),
				grammarCountMap.getOrDefault(l.getId(), 0)
			))
			.toList();
	}

	@Transactional(readOnly = true)
	public LessonResponse getLessonById(Long id, boolean isAdmin) {
		LessonEntity entity = lessonRepository.findById(id)
			.orElseThrow(() -> new ApiException(ApiErrorCode.LESSON_NOT_FOUND));
		// QTN-14: Hidden lesson is treated as not found for non-admin
		if (entity.isHidden() && !isAdmin) {
			throw new ApiException(ApiErrorCode.LESSON_NOT_FOUND);
		}
		int vocabCount = lessonVocabularyRepository.findAllByLessonIdOrderBySortOrderAsc(entity.getId()).size();
		int grammarCount = grammarPointRepository.findAllByLessonIdOrderBySortOrderAsc(entity.getId()).size();
		return LessonResponse.fromEntity(entity, vocabCount, grammarCount);
	}

	@Transactional(readOnly = true)
	public LessonResponse getLessonById(Long id) {
		return getLessonById(id, false);
	}

	@Transactional(readOnly = true)
	public LessonStudyResponse getLessonStudyContent(Long lessonId, boolean isAdmin) {
		LessonEntity lesson = lessonRepository.findById(lessonId)
			.orElseThrow(() -> new ApiException(ApiErrorCode.LESSON_NOT_FOUND));

		// QTN-14: Hidden lesson is treated as not found for non-admin
		if (lesson.isHidden() && !isAdmin) {
			throw new ApiException(ApiErrorCode.LESSON_NOT_FOUND);
		}

		List<LessonVocabularyEntity> relations = lessonVocabularyRepository.findAllByLessonIdOrderBySortOrderAsc(lessonId);
		List<VocabularyResponse> vocabularies = relations.stream()
			.map(LessonVocabularyEntity::getVocabulary)
			.filter(v -> !v.isHidden() || isAdmin)
			.map(VocabularyResponse::fromEntity)
			.toList();

		List<GrammarPointResponse> grammarPoints = grammarPointRepository.findAllByLessonIdOrderBySortOrderAsc(lessonId)
			.stream()
			.map(GrammarPointResponse::fromEntity)
			.toList();

		return LessonStudyResponse.from(lesson, vocabularies, grammarPoints);
	}

	@Transactional
	public LessonResponse createLesson(CreateLessonRequest req, Long userId) {
		HskLevelEntity level = levelRepository.findById(req.hskLevelId())
			.orElseThrow(() -> new ApiException(ApiErrorCode.HSK_LEVEL_NOT_FOUND));

		LessonEntity lesson = new LessonEntity(level, req.title(), req.description(), req.sortOrder(), userId);
		LessonEntity saved = lessonRepository.save(lesson);
		return LessonResponse.fromEntity(saved, 0, 0);
	}

	@Transactional
	public LessonResponse updateLesson(Long lessonId, UpdateLessonRequest req) {
		LessonEntity lesson = lessonRepository.findById(lessonId)
			.orElseThrow(() -> new ApiException(ApiErrorCode.LESSON_NOT_FOUND));

		if (req.title() != null && !req.title().isBlank()) {
			lesson.setTitle(req.title().trim());
		}
		if (req.description() != null) {
			lesson.setDescription(req.description());
		}
		if (req.sortOrder() != null) {
			lesson.setSortOrder(req.sortOrder());
		}
		if (req.hidden() != null) {
			lesson.setHidden(req.hidden());
		}

		LessonEntity saved = lessonRepository.save(lesson);
		int vocabCount = lessonVocabularyRepository.findAllByLessonIdOrderBySortOrderAsc(saved.getId()).size();
		int grammarCount = grammarPointRepository.findAllByLessonIdOrderBySortOrderAsc(saved.getId()).size();
		return LessonResponse.fromEntity(saved, vocabCount, grammarCount);
	}

	@Transactional
	public void hideLesson(Long lessonId) {
		LessonEntity lesson = lessonRepository.findById(lessonId)
			.orElseThrow(() -> new ApiException(ApiErrorCode.LESSON_NOT_FOUND));
		// QTN-14: Soft hide instead of hard delete
		lesson.setHidden(true);
		lessonRepository.save(lesson);
	}

	@Transactional
	public List<LessonResponse> reorderLessons(Long levelId, List<Long> orderedLessonIds) {
		if (!levelRepository.existsById(levelId)) {
			throw new ApiException(ApiErrorCode.HSK_LEVEL_NOT_FOUND);
		}
		List<LessonEntity> existingLessons = lessonRepository.findAllByHskLevelIdOrderBySortOrderAsc(levelId);
		Map<Long, LessonEntity> byId = existingLessons.stream()
			.collect(Collectors.toMap(LessonEntity::getId, l -> l));

		int order = 1;
		Set<Long> assigned = new HashSet<>();
		for (Long lessonId : orderedLessonIds) {
			LessonEntity entity = byId.get(lessonId);
			if (entity != null && assigned.add(lessonId)) {
				entity.setSortOrder(order++);
			}
		}
		for (LessonEntity remaining : existingLessons) {
			if (!assigned.contains(remaining.getId())) {
				remaining.setSortOrder(order++);
			}
		}
		lessonRepository.saveAll(existingLessons);
		return getLessonsByLevel(levelId, true);
	}

	// ==================== 3. VOCABULARIES ====================

	@Transactional(readOnly = true)
	public List<VocabularyResponse> getAccessibleVocabularies(Long userId, String query) {
		List<VocabularyEntity> list = vocabularyRepository.searchAccessibleVocabularies(userId, query != null ? query.trim() : null);
		return list.stream().map(VocabularyResponse::fromEntity).toList();
	}

	@Transactional(readOnly = true)
	public List<VocabularyResponse> getVocabulariesByLevel(Long levelId) {
		return vocabularyRepository.findAllByHskLevelIdAndHiddenFalse(levelId)
			.stream().map(VocabularyResponse::fromEntity).toList();
	}

	@Transactional(readOnly = true)
	public List<VocabularyResponse> getLessonVocabularies(Long lessonId, boolean isAdmin) {
		LessonEntity lesson = lessonRepository.findById(lessonId)
			.orElseThrow(() -> new ApiException(ApiErrorCode.LESSON_NOT_FOUND));
		// QTN-14: Hidden lesson is treated as not found for non-admin
		if (lesson.isHidden() && !isAdmin) {
			throw new ApiException(ApiErrorCode.LESSON_NOT_FOUND);
		}
		List<LessonVocabularyEntity> relations = lessonVocabularyRepository.findAllByLessonIdOrderBySortOrderAsc(lessonId);
		return relations.stream()
			.map(LessonVocabularyEntity::getVocabulary)
			.filter(v -> !v.isHidden() || isAdmin)
			.map(VocabularyResponse::fromEntity)
			.toList();
	}

	@Transactional(readOnly = true)
	public List<VocabularyResponse> getLessonVocabularies(Long lessonId) {
		return getLessonVocabularies(lessonId, false);
	}

	@Transactional
	public VocabularyResponse createVocabulary(CreateVocabularyRequest req, Long userId, boolean isAdmin) {
		boolean isPrivate = Boolean.TRUE.equals(req.isPrivate());
		if (!isPrivate && !isAdmin) {
			throw new ApiException(ApiErrorCode.FORBIDDEN, "Chỉ Quản trị viên mới được thêm từ vựng vào kho chung hệ thống");
		}
		Long ownerId = isPrivate ? userId : null;
		String ownerKey = VocabularyEntity.buildOwnerKey(ownerId, req.hanzi(), req.pinyin());

		// QTN-07: Uniqueness check for Hanzi and Pinyin pair
		if (vocabularyRepository.existsByOwnerKey(ownerKey)) {
			throw new ApiException(ApiErrorCode.VOCABULARY_ALREADY_EXISTS);
		}

		HskLevelEntity level = null;
		if (req.hskLevelId() != null) {
			level = levelRepository.findById(req.hskLevelId()).orElse(null);
		}

		VocabularyEntity entity = new VocabularyEntity(
			req.hanzi().trim(),
			req.pinyin().trim(),
			req.meaning().trim(),
			req.partOfSpeech(),
			req.audioUrl(),
			req.exampleSentence(),
			req.examplePinyin(),
			req.exampleMeaning(),
			level,
			ownerId
		);

		VocabularyEntity saved = vocabularyRepository.save(entity);
		return VocabularyResponse.fromEntity(saved);
	}

	@Transactional
	public VocabularyResponse createVocabulary(CreateVocabularyRequest req, Long userId) {
		return createVocabulary(req, userId, true);
	}

	@Transactional
	public VocabularyResponse updateVocabulary(Long id, UpdateVocabularyRequest req, Long userId, boolean isAdmin) {
		VocabularyEntity entity = vocabularyRepository.findById(id)
			.orElseThrow(() -> new ApiException(ApiErrorCode.VOCABULARY_NOT_FOUND));

		if (entity.getOwnerId() == null) {
			if (!isAdmin) {
				throw new ApiException(ApiErrorCode.FORBIDDEN, "Chỉ Quản trị viên mới được chỉnh sửa từ vựng hệ thống");
			}
		} else if (!Objects.equals(entity.getOwnerId(), userId) && !isAdmin) {
			throw new ApiException(ApiErrorCode.FORBIDDEN);
		}

		boolean needOwnerKeyUpdate = false;
		if (req.hanzi() != null && !req.hanzi().isBlank()) {
			entity.setHanzi(req.hanzi().trim());
			needOwnerKeyUpdate = true;
		}
		if (req.pinyin() != null && !req.pinyin().isBlank()) {
			entity.setPinyin(req.pinyin().trim());
			needOwnerKeyUpdate = true;
		}

		if (needOwnerKeyUpdate) {
			String newKey = VocabularyEntity.buildOwnerKey(entity.getOwnerId(), entity.getHanzi(), entity.getPinyin());
			if (!newKey.equals(entity.getOwnerKey()) && vocabularyRepository.existsByOwnerKey(newKey)) {
				throw new ApiException(ApiErrorCode.VOCABULARY_ALREADY_EXISTS);
			}
		}

		if (req.meaning() != null && !req.meaning().isBlank()) {
			entity.setMeaning(req.meaning().trim());
		}
		if (req.partOfSpeech() != null) {
			entity.setPartOfSpeech(req.partOfSpeech());
		}
		if (req.audioUrl() != null) {
			entity.setAudioUrl(req.audioUrl());
		}
		if (req.exampleSentence() != null) {
			entity.setExampleSentence(req.exampleSentence());
		}
		if (req.examplePinyin() != null) {
			entity.setExamplePinyin(req.examplePinyin());
		}
		if (req.exampleMeaning() != null) {
			entity.setExampleMeaning(req.exampleMeaning());
		}
		if (req.hskLevelId() != null) {
			levelRepository.findById(req.hskLevelId()).ifPresent(entity::setHskLevel);
		}
		if (req.hidden() != null) {
			entity.setHidden(req.hidden());
		}

		VocabularyEntity saved = vocabularyRepository.save(entity);
		return VocabularyResponse.fromEntity(saved);
	}

	@Transactional
	public void hideOrDeleteVocabulary(Long id, Long userId, boolean isAdmin) {
		VocabularyEntity entity = vocabularyRepository.findById(id)
			.orElseThrow(() -> new ApiException(ApiErrorCode.VOCABULARY_NOT_FOUND));

		if (entity.getOwnerId() == null) {
			if (!isAdmin) {
				throw new ApiException(ApiErrorCode.FORBIDDEN, "Chỉ Quản trị viên mới được xóa/ẩn từ vựng hệ thống");
			}
		} else if (!Objects.equals(entity.getOwnerId(), userId) && !isAdmin) {
			throw new ApiException(ApiErrorCode.FORBIDDEN);
		}

		// QTN-14: If used in lessons or sets, soft hide
		boolean isUsedInLesson = lessonVocabularyRepository.existsByVocabularyId(id);
		boolean isUsedInSet = vocabSetItemRepository.existsByVocabularyId(id);

		if (isUsedInLesson || isUsedInSet) {
			entity.setHidden(true);
			vocabularyRepository.save(entity);
		} else {
			vocabularyRepository.delete(entity);
		}
	}

	@Transactional
	public void addVocabularyToLesson(Long lessonId, Long vocabularyId, Integer sortOrder) {
		LessonEntity lesson = lessonRepository.findById(lessonId)
			.orElseThrow(() -> new ApiException(ApiErrorCode.LESSON_NOT_FOUND));
		VocabularyEntity vocabulary = vocabularyRepository.findById(vocabularyId)
			.orElseThrow(() -> new ApiException(ApiErrorCode.VOCABULARY_NOT_FOUND));

		LessonVocabularyId relId = new LessonVocabularyId(lessonId, vocabularyId);
		if (lessonVocabularyRepository.existsById(relId)) {
			return;
		}

		LessonVocabularyEntity relation = new LessonVocabularyEntity(lesson, vocabulary, sortOrder != null ? sortOrder : 1);
		lessonVocabularyRepository.save(relation);
	}

	@Transactional
	public VocabularyResponse createOrAddVocabularyToLesson(Long lessonId, CreateVocabularyRequest req, Long userId) {
		LessonEntity lesson = lessonRepository.findById(lessonId)
			.orElseThrow(() -> new ApiException(ApiErrorCode.LESSON_NOT_FOUND));

		Long ownerId = Boolean.TRUE.equals(req.isPrivate()) ? userId : null;
		String ownerKey = VocabularyEntity.buildOwnerKey(ownerId, req.hanzi(), req.pinyin());

		VocabularyEntity vocab = vocabularyRepository.findByOwnerKey(ownerKey).orElse(null);
		if (vocab == null) {
			HskLevelEntity level = null;
			if (req.hskLevelId() != null) {
				level = levelRepository.findById(req.hskLevelId()).orElse(null);
			}
			if (level == null) {
				level = lesson.getHskLevel();
			}

			vocab = new VocabularyEntity(
				req.hanzi().trim(),
				req.pinyin().trim(),
				req.meaning().trim(),
				req.partOfSpeech(),
				req.audioUrl(),
				req.exampleSentence(),
				req.examplePinyin(),
				req.exampleMeaning(),
				level,
				ownerId
			);
			vocab = vocabularyRepository.save(vocab);
		} else {
			if (vocab.isHidden()) {
				vocab.setHidden(false);
			}
			if (req.meaning() != null && !req.meaning().isBlank()) {
				vocab.setMeaning(req.meaning().trim());
			}
			if (req.partOfSpeech() != null && !req.partOfSpeech().isBlank()) {
				vocab.setPartOfSpeech(req.partOfSpeech());
			}
			if (req.audioUrl() != null && !req.audioUrl().isBlank()) {
				vocab.setAudioUrl(req.audioUrl());
			}
			if (req.exampleSentence() != null) {
				vocab.setExampleSentence(req.exampleSentence());
				vocab.setExamplePinyin(req.examplePinyin());
				vocab.setExampleMeaning(req.exampleMeaning());
			}
			vocab = vocabularyRepository.save(vocab);
		}

		LessonVocabularyId relId = new LessonVocabularyId(lesson.getId(), vocab.getId());
		if (!lessonVocabularyRepository.existsById(relId)) {
			int currentCount = lessonVocabularyRepository.findAllByLessonIdOrderBySortOrderAsc(lesson.getId()).size();
			lessonVocabularyRepository.save(new LessonVocabularyEntity(lesson, vocab, currentCount + 1));
		}

		return VocabularyResponse.fromEntity(vocab);
	}

	@Transactional
	public void removeVocabularyFromLesson(Long lessonId, Long vocabularyId) {
		lessonVocabularyRepository.deleteByLessonIdAndVocabularyId(lessonId, vocabularyId);
	}

	// ==================== 4. AUDIO UPLOAD (HTT-03-CN-006) ====================

	public String uploadAudio(MultipartFile file) {
		if (file == null || file.isEmpty()) {
			throw new ApiException(ApiErrorCode.VALIDATION_FAILED);
		}

		if (file.getSize() > MAX_AUDIO_BYTES) {
			throw new ApiException(ApiErrorCode.FILE_TOO_LARGE);
		}

		String originalName = file.getOriginalFilename();
		String ext = "";
		if (originalName != null && originalName.contains(".")) {
			ext = originalName.substring(originalName.lastIndexOf(".")).toLowerCase();
		}

		if (!List.of(".mp3", ".wav", ".ogg", ".m4a").contains(ext)) {
			throw new ApiException(ApiErrorCode.INVALID_FILE_FORMAT);
		}

		try {
			Path dir = Paths.get(UPLOAD_AUDIO_DIR);
			if (!Files.exists(dir)) {
				Files.createDirectories(dir);
			}

			String filename = "audio_" + UUID.randomUUID() + ext;
			Path targetPath = dir.resolve(filename);
			Files.copy(file.getInputStream(), targetPath, StandardCopyOption.REPLACE_EXISTING);

			return "/" + UPLOAD_AUDIO_DIR + "/" + filename;
		} catch (IOException e) {
			log.error("Failed to store audio file", e);
			throw new ApiException(ApiErrorCode.INTERNAL_ERROR);
		}
	}

	@Transactional(readOnly = true)
	public VocabularyAudioResponse getVocabularyAudio(Long vocabularyId) {
		VocabularyEntity vocab = vocabularyRepository.findById(vocabularyId)
			.orElseThrow(() -> new ApiException(ApiErrorCode.VOCABULARY_NOT_FOUND));

		if (vocab.isHidden()) {
			throw new ApiException(ApiErrorCode.VOCABULARY_NOT_FOUND);
		}

		String audioUrl = vocab.getAudioUrl();
		if (audioUrl == null || audioUrl.trim().isEmpty()) {
			throw new ApiException(ApiErrorCode.AUDIO_NOT_FOUND);
		}

		// HTT-04-CN-003-TC-03: Xử lý khi tệp audio không tồn tại
		if (audioUrl.startsWith("/uploads/") || audioUrl.startsWith("uploads/")) {
			String relative = audioUrl.startsWith("/") ? audioUrl.substring(1) : audioUrl;
			Path filePath = Paths.get(relative);
			if (!Files.exists(filePath)) {
				throw new ApiException(ApiErrorCode.AUDIO_FILE_NOT_FOUND);
			}
		}

		return new VocabularyAudioResponse(vocab.getId(), vocab.getHanzi(), vocab.getPinyin(), audioUrl);
	}

	// ==================== 5. BULK IMPORT (HTT-03-CN-007 / QTN-07) ====================

	@Transactional
	public ImportVocabularyResult importVocabularies(MultipartFile file, Long levelId, Long userId, boolean isPrivate, boolean isAdmin) {
		if (!isPrivate && !isAdmin) {
			throw new ApiException(ApiErrorCode.FORBIDDEN, "Chỉ Quản trị viên mới được import từ vựng vào kho chung hệ thống");
		}
		if (file == null || file.isEmpty()) {
			throw new ApiException(ApiErrorCode.VALIDATION_FAILED);
		}

		HskLevelEntity level = null;
		if (levelId != null) {
			level = levelRepository.findById(levelId).orElse(null);
		}

		Long ownerId = isPrivate ? userId : null;
		List<String> errors = new ArrayList<>();
		int totalRows = 0;
		int successCount = 0;
		int skippedCount = 0;

		try (BufferedReader reader = new BufferedReader(new InputStreamReader(file.getInputStream(), StandardCharsets.UTF_8))) {
			String line;
			boolean isFirst = true;

			while ((line = reader.readLine()) != null) {
				if (totalRows >= 1000) {
					errors.add("Đã đạt giới hạn tối đa 1000 dòng");
					break;
				}

				if (isFirst) {
					isFirst = false;
					if (line.toLowerCase().contains("hanzi") || line.toLowerCase().contains("chữ hán")) {
						continue; // skip header line
					}
				}

				if (line.trim().isEmpty()) {
					continue;
				}

				totalRows++;
				String[] parts = line.split("[,;\t]");
				if (parts.length < 3) {
					skippedCount++;
					errors.add("Dòng " + totalRows + ": Thiếu dữ liệu bắt buộc (Hanzi, Pinyin, Meaning)");
					continue;
				}

				String hanzi = sanitizeFormula(parts[0].trim());
				String pinyin = sanitizeFormula(parts[1].trim());
				String meaning = sanitizeFormula(parts[2].trim());
				String partOfSpeech = parts.length > 3 ? sanitizeFormula(parts[3].trim()) : null;
				String exampleSentence = parts.length > 4 ? sanitizeFormula(parts[4].trim()) : null;
				String examplePinyin = parts.length > 5 ? sanitizeFormula(parts[5].trim()) : null;
				String exampleMeaning = parts.length > 6 ? sanitizeFormula(parts[6].trim()) : null;

				if (hanzi.isEmpty() || pinyin.isEmpty() || meaning.isEmpty()) {
					skippedCount++;
					continue;
				}

				String ownerKey = VocabularyEntity.buildOwnerKey(ownerId, hanzi, pinyin);
				if (vocabularyRepository.existsByOwnerKey(ownerKey)) {
					skippedCount++;
					errors.add("Dòng " + totalRows + ": Từ '" + hanzi + " (" + pinyin + ")' đã tồn tại trong kho");
					continue;
				}

				VocabularyEntity entity = new VocabularyEntity(
					hanzi, pinyin, meaning, partOfSpeech, null,
					exampleSentence, examplePinyin, exampleMeaning,
					level, ownerId
				);
				vocabularyRepository.save(entity);
				successCount++;
			}
		} catch (IOException e) {
			log.error("Failed to read import file", e);
			throw new ApiException(ApiErrorCode.INTERNAL_ERROR);
		}

		return new ImportVocabularyResult(totalRows, successCount, skippedCount, errors);
	}

	/**
	 * QTN-07: Anti-formula injection: escapes starting characters =, +, -, @
	 */
	private String sanitizeFormula(String value) {
		if (value == null) return "";
		String trimmed = value.trim();
		if (trimmed.startsWith("=") || trimmed.startsWith("+") || trimmed.startsWith("-") || trimmed.startsWith("@")) {
			return "'" + trimmed;
		}
		return trimmed;
	}

	// ==================== 6. GRAMMAR POINTS ====================

	@Transactional(readOnly = true)
	public List<GrammarPointResponse> getGrammarPointsByLesson(Long lessonId, boolean isAdmin) {
		LessonEntity lesson = lessonRepository.findById(lessonId)
			.orElseThrow(() -> new ApiException(ApiErrorCode.LESSON_NOT_FOUND));
		// QTN-14: Hidden lesson is treated as not found for non-admin
		if (lesson.isHidden() && !isAdmin) {
			throw new ApiException(ApiErrorCode.LESSON_NOT_FOUND);
		}
		return grammarPointRepository.findAllByLessonIdOrderBySortOrderAsc(lessonId)
			.stream().map(GrammarPointResponse::fromEntity).toList();
	}

	@Transactional(readOnly = true)
	public List<GrammarPointResponse> getGrammarPointsByLesson(Long lessonId) {
		return getGrammarPointsByLesson(lessonId, false);
	}

	@Transactional
	public GrammarPointResponse createGrammarPoint(Long lessonId, CreateGrammarPointRequest req) {
		LessonEntity lesson = lessonRepository.findById(lessonId)
			.orElseThrow(() -> new ApiException(ApiErrorCode.LESSON_NOT_FOUND));

		GrammarPointEntity point = new GrammarPointEntity(
			lesson, req.title().trim(), req.structure(), req.explanation().trim(), req.sortOrder()
		);

		if (req.examples() != null) {
			for (var exReq : req.examples()) {
				GrammarExampleEntity example = new GrammarExampleEntity(
					exReq.hanzi().trim(), exReq.pinyin().trim(), exReq.meaning().trim(), exReq.sortOrder()
				);
				point.addExample(example);
			}
		}

		GrammarPointEntity saved = grammarPointRepository.save(point);
		return GrammarPointResponse.fromEntity(saved);
	}

	@Transactional
	public GrammarPointResponse updateGrammarPoint(Long id, UpdateGrammarPointRequest req) {
		GrammarPointEntity point = grammarPointRepository.findById(id)
			.orElseThrow(() -> new ApiException(ApiErrorCode.GRAMMAR_POINT_NOT_FOUND));

		point.setTitle(req.title().trim());
		point.setStructure(req.structure() != null && !req.structure().isBlank() ? req.structure().trim() : null);
		point.setExplanation(req.explanation().trim());
		if (req.sortOrder() != null) {
			point.setSortOrder(req.sortOrder());
		}

		if (req.examples() != null) {
			point.getExamples().clear();
			int idx = 1;
			for (var exReq : req.examples()) {
				int order = exReq.sortOrder() != null ? exReq.sortOrder() : idx;
				GrammarExampleEntity example = new GrammarExampleEntity(
					exReq.hanzi().trim(), exReq.pinyin().trim(), exReq.meaning().trim(), order
				);
				point.addExample(example);
				idx++;
			}
		}

		GrammarPointEntity saved = grammarPointRepository.save(point);
		return GrammarPointResponse.fromEntity(saved);
	}

	@Transactional
	public void deleteGrammarPoint(Long id) {
		GrammarPointEntity point = grammarPointRepository.findById(id)
			.orElseThrow(() -> new ApiException(ApiErrorCode.GRAMMAR_POINT_NOT_FOUND));
		grammarPointRepository.delete(point);
	}

	// ==================== 7. VOCAB SETS & CLASS SHARING ====================

	@Transactional(readOnly = true)
	public List<VocabSetResponse> getTeacherVocabSets(Long teacherId) {
		List<VocabSetEntity> sets = vocabSetRepository.findAllByTeacherIdOrderByCreatedAtDesc(teacherId);
		if (sets.isEmpty()) {
			return List.of();
		}

		List<Long> setIds = sets.stream().map(VocabSetEntity::getId).toList();

		// Batch count items per set in 1 query (tránh N+1)
		Map<Long, Integer> itemCountBySetId = new LinkedHashMap<>();
		for (Object[] row : vocabSetItemRepository.countItemsGroupedByVocabSetIdIn(setIds)) {
			Long setId = ((Number) row[0]).longValue();
			int count = ((Number) row[1]).intValue();
			itemCountBySetId.put(setId, count);
		}

		// Batch load assigned classes per set in 1 JOIN FETCH query (tránh N+1)
		Map<Long, List<VocabSetResponse.AssignedClassSummary>> assignedClassesBySetId = new LinkedHashMap<>();
		for (ClassVocabSetEntity rel : classVocabSetRepository.findAllWithClassroomByVocabSetIdIn(setIds)) {
			Long setId = rel.getVocabSet().getId();
			ClassEntity classroom = rel.getClassroom();
			assignedClassesBySetId
				.computeIfAbsent(setId, ignored -> new ArrayList<>())
				.add(new VocabSetResponse.AssignedClassSummary(
					classroom.getId(),
					classroom.getTitle(),
					classroom.getJoinCode()
				));
		}

		return sets.stream()
			.map(s -> VocabSetResponse.fromEntity(
				s,
				itemCountBySetId.getOrDefault(s.getId(), 0),
				assignedClassesBySetId.getOrDefault(s.getId(), List.of())
			))
			.toList();
	}

	@Transactional
	public VocabSetResponse createVocabSet(CreateVocabSetRequest req, Long teacherId) {
		VocabSetEntity set = new VocabSetEntity(
				teacherId,
				req.folderId(),
				req.title().trim(),
				req.description(),
				Boolean.TRUE.equals(req.isPublic()),
				req.color() != null && !req.color().isBlank() ? req.color().trim() : "#10b981"
		);
		if (Boolean.TRUE.equals(req.isPublic())) {
			set.setShareCode("SET-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
		}
		VocabSetEntity saved = vocabSetRepository.save(set);

		int count = 0;
		if (req.vocabularyIds() != null) {
			int order = 1;
			for (Long vId : req.vocabularyIds()) {
				var vocabOpt = vocabularyRepository.findById(vId);
				if (vocabOpt.isPresent()) {
					VocabSetItemEntity item = new VocabSetItemEntity(saved, vocabOpt.get(), order++);
					vocabSetItemRepository.save(item);
					count++;
				}
			}
		}

		return VocabSetResponse.fromEntity(saved, count);
	}

	@Transactional
	public void assignVocabSetToClass(Long classId, Long vocabSetId, Long teacherId) {
		ClassEntity classroom = classRepository.findById(classId)
			.orElseThrow(() -> new ApiException(ApiErrorCode.CLASS_NOT_FOUND));

		if (!Objects.equals(classroom.getTeacher().getId(), teacherId)) {
			throw new ApiException(ApiErrorCode.FORBIDDEN);
		}

		VocabSetEntity set = vocabSetRepository.findById(vocabSetId)
			.orElseThrow(() -> new ApiException(ApiErrorCode.VOCAB_SET_NOT_FOUND));

		ClassVocabSetId relId = new ClassVocabSetId(classId, vocabSetId);
		if (classVocabSetRepository.existsById(relId)) {
			return;
		}

		ClassVocabSetEntity relation = new ClassVocabSetEntity(classroom, set);
		classVocabSetRepository.save(relation);
	}

	@Transactional
	public void unassignVocabSetFromClass(Long classId, Long vocabSetId, Long teacherId) {
		ClassEntity classroom = classRepository.findById(classId)
			.orElseThrow(() -> new ApiException(ApiErrorCode.CLASS_NOT_FOUND));

		if (!Objects.equals(classroom.getTeacher().getId(), teacherId)) {
			throw new ApiException(ApiErrorCode.FORBIDDEN);
		}

		classVocabSetRepository.deleteByClassroomIdAndVocabSetId(classId, vocabSetId);
	}

	@Transactional(readOnly = true)
	public List<VocabSetResponse> getClassVocabSets(Long classId, Long userId) {
		ClassEntity classroom = classRepository.findById(classId)
			.orElseThrow(() -> new ApiException(ApiErrorCode.CLASS_NOT_FOUND));

		// Only teacher or active member can view class vocab sets
		boolean isTeacher = Objects.equals(classroom.getTeacher().getId(), userId);
		boolean isMember = classMemberRepository.findByClassroom_IdAndStudent_Id(classId, userId)
			.map(m -> m.getStatus() == ClassMemberStatus.ACTIVE).orElse(false);

		if (!isTeacher && !isMember) {
			throw new ApiException(ApiErrorCode.FORBIDDEN);
		}

		List<ClassVocabSetEntity> assignments = classVocabSetRepository.findAllByClassroomId(classId);
		if (assignments.isEmpty()) {
			return List.of();
		}
		List<Long> setIds = assignments.stream().map(a -> a.getVocabSet().getId()).toList();
		Map<Long, Integer> itemCountBySetId = new LinkedHashMap<>();
		for (Object[] row : vocabSetItemRepository.countItemsGroupedByVocabSetIdIn(setIds)) {
			itemCountBySetId.put(((Number) row[0]).longValue(), ((Number) row[1]).intValue());
		}

		return assignments.stream().map(a -> {
			VocabSetEntity s = a.getVocabSet();
			return VocabSetResponse.fromEntity(s, itemCountBySetId.getOrDefault(s.getId(), 0));
		}).toList();
	}

	@Transactional(readOnly = true)
	public List<VocabularyResponse> getTeacherPrivateVocabularies(Long teacherId) {
		return vocabularyRepository.findAllByOwnerIdAndHiddenFalse(teacherId)
			.stream().map(VocabularyResponse::fromEntity).toList();
	}

	@Transactional(readOnly = true)
	public Page<VocabularyResponse> searchTeacherPrivateVocabularies(
			Long teacherId, String keyword, String partOfSpeech, Pageable pageable) {
		String cleanKeyword = (keyword != null && !keyword.isBlank()) ? keyword.trim() : null;
		String cleanPos = (partOfSpeech != null && !partOfSpeech.isBlank()) ? partOfSpeech.trim() : null;
		return vocabularyRepository.searchTeacherPrivateVocabularies(teacherId, cleanKeyword, cleanPos, pageable)
			.map(VocabularyResponse::fromEntity);
	}

	@Transactional(readOnly = true)
	public List<VocabularyResponse> getVocabSetItems(Long vocabSetId, Long userId) {
		VocabSetEntity set = vocabSetRepository.findById(vocabSetId)
			.orElseThrow(() -> new ApiException(ApiErrorCode.VOCAB_SET_NOT_FOUND));

		boolean isOwner = Objects.equals(set.getTeacherId(), userId);
		if (!isOwner) {
			List<ClassVocabSetEntity> assignments = classVocabSetRepository.findAllByVocabSetId(vocabSetId);
			boolean hasAccess = assignments.stream()
				.anyMatch(a -> Objects.equals(a.getClassroom().getTeacher().getId(), userId) ||
					 classMemberRepository.findByClassroom_IdAndStudent_Id(a.getClassroom().getId(), userId)
						.map(m -> m.getStatus() == ClassMemberStatus.ACTIVE).orElse(false));
			if (!hasAccess) {
				throw new ApiException(ApiErrorCode.FORBIDDEN);
			}
		}

		return vocabSetItemRepository.findAllByVocabSetIdOrderBySortOrderAsc(vocabSetId)
			.stream()
			.map(item -> VocabularyResponse.fromEntity(item.getVocabulary()))
			.toList();
	}

	@Transactional
	public void addVocabularyToVocabSet(Long vocabSetId, Long vocabularyId, Long teacherId) {
		VocabSetEntity set = vocabSetRepository.findById(vocabSetId)
			.orElseThrow(() -> new ApiException(ApiErrorCode.VOCAB_SET_NOT_FOUND));
		if (!Objects.equals(set.getTeacherId(), teacherId)) {
			throw new ApiException(ApiErrorCode.FORBIDDEN);
		}
		VocabularyEntity vocab = vocabularyRepository.findById(vocabularyId)
			.orElseThrow(() -> new ApiException(ApiErrorCode.VOCABULARY_NOT_FOUND));

		int currentCount = vocabSetItemRepository.findAllByVocabSetIdOrderBySortOrderAsc(vocabSetId).size();
		VocabSetItemEntity item = new VocabSetItemEntity(set, vocab, currentCount + 1);
		vocabSetItemRepository.save(item);
	}

	@Transactional
	public BatchAddVocabSetItemsResponse addVocabulariesBatchToVocabSet(Long vocabSetId, List<Long> vocabularyIds, Long teacherId) {
		VocabSetEntity set = vocabSetRepository.findById(vocabSetId)
			.orElseThrow(() -> new ApiException(ApiErrorCode.VOCAB_SET_NOT_FOUND));
		if (!Objects.equals(set.getTeacherId(), teacherId)) {
			throw new ApiException(ApiErrorCode.FORBIDDEN);
		}
		if (vocabularyIds == null || vocabularyIds.isEmpty()) {
			return new BatchAddVocabSetItemsResponse(0, 0);
		}

		List<VocabSetItemEntity> currentItems = vocabSetItemRepository.findAllByVocabSetIdOrderBySortOrderAsc(vocabSetId);
		Set<Long> existingVocabIds = currentItems.stream()
			.map(item -> item.getVocabulary().getId())
			.collect(Collectors.toSet());

		List<VocabularyEntity> vocabsToAdd = vocabularyRepository.findAllById(vocabularyIds);
		int currentOrder = currentItems.size();
		List<VocabSetItemEntity> newItems = new ArrayList<>();

		for (VocabularyEntity vocab : vocabsToAdd) {
			if (!existingVocabIds.contains(vocab.getId())) {
				currentOrder++;
				newItems.add(new VocabSetItemEntity(set, vocab, currentOrder));
				existingVocabIds.add(vocab.getId());
			}
		}

		if (!newItems.isEmpty()) {
			vocabSetItemRepository.saveAll(newItems);
		}

		return new BatchAddVocabSetItemsResponse(newItems.size(), vocabularyIds.size());
	}

	@Transactional
	public void removeVocabularyFromVocabSet(Long vocabSetId, Long vocabularyId, Long teacherId) {
		VocabSetEntity set = vocabSetRepository.findById(vocabSetId)
			.orElseThrow(() -> new ApiException(ApiErrorCode.VOCAB_SET_NOT_FOUND));
		if (!Objects.equals(set.getTeacherId(), teacherId)) {
			throw new ApiException(ApiErrorCode.FORBIDDEN);
		}
		vocabSetItemRepository.deleteByVocabSetIdAndVocabularyId(vocabSetId, vocabularyId);
	}

	@Transactional
	public BatchRemoveVocabSetItemsResponse removeVocabulariesBatchFromVocabSet(
			Long vocabSetId,
			List<Long> vocabularyIds,
			Long teacherId) {
		VocabSetEntity set = vocabSetRepository.findById(vocabSetId)
			.orElseThrow(() -> new ApiException(ApiErrorCode.VOCAB_SET_NOT_FOUND));
		if (!Objects.equals(set.getTeacherId(), teacherId)) {
			throw new ApiException(ApiErrorCode.FORBIDDEN);
		}
		if (vocabularyIds == null || vocabularyIds.isEmpty()) {
			return new BatchRemoveVocabSetItemsResponse(0, 0);
		}

		Set<Long> distinctIds = vocabularyIds.stream()
			.filter(Objects::nonNull)
			.collect(Collectors.toCollection(LinkedHashSet::new));
		if (distinctIds.isEmpty()) {
			return new BatchRemoveVocabSetItemsResponse(0, vocabularyIds.size());
		}

		int removed = vocabSetItemRepository.deleteByVocabSetIdAndVocabularyIdIn(vocabSetId, distinctIds);
		return new BatchRemoveVocabSetItemsResponse(removed, distinctIds.size());
	}

	@Transactional
	public void deleteVocabSet(Long vocabSetId, Long teacherId) {
		VocabSetEntity set = vocabSetRepository.findById(vocabSetId)
			.orElseThrow(() -> new ApiException(ApiErrorCode.VOCAB_SET_NOT_FOUND));
		if (!Objects.equals(set.getTeacherId(), teacherId)) {
			throw new ApiException(ApiErrorCode.FORBIDDEN);
		}
		classVocabSetRepository.findAll().stream()
			.filter(c -> Objects.equals(c.getVocabSet().getId(), vocabSetId))
			.forEach(classVocabSetRepository::delete);
		vocabSetItemRepository.findAllByVocabSetIdOrderBySortOrderAsc(vocabSetId)
			.forEach(vocabSetItemRepository::delete);
		vocabSetRepository.delete(set);
	}

	@Transactional(readOnly = true)
	public List<VocabSetSummaryDto> getMyVocabSets(Long userId, Long folderId) {
		List<VocabSetEntity> sets;
		if (folderId != null) {
			sets = vocabSetRepository.findByTeacherIdAndFolderIdOrderByCreatedAtDesc(userId, folderId);
		} else {
			sets = vocabSetRepository.findAllByTeacherIdOrderByCreatedAtDesc(userId);
		}

		return sets.stream().map(s -> {
			int wordCount = (int) vocabSetItemRepository.countByVocabSetId(s.getId());
			List<Long> vIds = vocabSetItemRepository.findVocabularyIdsByVocabSetId(s.getId());
			int mastered = vIds.isEmpty() ? 0 : (int) vocabLearningRepository.countMasteredInList(userId, vIds);
			return VocabSetSummaryDto.fromEntity(s, wordCount, mastered);
		}).toList();
	}

	/**
	 * Trả về các bộ từ vựng học viên có thể dùng để luyện tập: bộ từ cá nhân/đã lưu và bộ từ được giao qua các lớp đang tham gia.
	 */
	@Transactional(readOnly = true)
	public List<VocabSetSummaryDto> getPracticeAccessibleVocabSets(Long userId) {
		Map<Long, VocabSetEntity> orderedSets = new LinkedHashMap<>();
		for (VocabSetEntity owned : vocabSetRepository.findAllByTeacherIdOrderByCreatedAtDesc(userId)) {
			orderedSets.putIfAbsent(owned.getId(), owned);
		}
		for (VocabSetEntity classSet : classVocabSetRepository.findVocabSetsForActiveStudent(userId, ClassMemberStatus.ACTIVE)) {
			orderedSets.putIfAbsent(classSet.getId(), classSet);
		}
		if (orderedSets.isEmpty()) {
			return List.of();
		}

		Map<Long, List<Long>> vocabIdsBySet = new LinkedHashMap<>();
		Set<Long> allVocabIds = new LinkedHashSet<>();
		for (Object[] row : vocabSetItemRepository.findSetAndVocabularyIdsByVocabSetIdIn(orderedSets.keySet())) {
			Long setId = ((Number) row[0]).longValue();
			Long vocabId = ((Number) row[1]).longValue();
			vocabIdsBySet.computeIfAbsent(setId, ignored -> new ArrayList<>()).add(vocabId);
			allVocabIds.add(vocabId);
		}

		Set<Long> masteredVocabIds = new HashSet<>();
		if (!allVocabIds.isEmpty()) {
			for (VocabLearningEntity vl : vocabLearningRepository.findAllById_UserIdAndId_VocabularyIdIn(userId, allVocabIds)) {
				if (vl.isMastered()) {
					masteredVocabIds.add(vl.getId().getVocabularyId());
				}
			}
		}

		return orderedSets.values().stream()
				.map(s -> {
					List<Long> vIds = vocabIdsBySet.getOrDefault(s.getId(), List.of());
					int mastered = (int) vIds.stream().distinct().filter(masteredVocabIds::contains).count();
					return VocabSetSummaryDto.fromEntity(s, vIds.size(), mastered);
				})
				.toList();
	}

	@Transactional(readOnly = true)
	public List<VocabSetSummaryDto> getCommunityVocabSets(Long userId) {
		return vocabSetRepository.findByIsPublicTrueOrderByCreatedAtDesc().stream().map(s -> {
			int wordCount = (int) vocabSetItemRepository.countByVocabSetId(s.getId());
			List<Long> vIds = vocabSetItemRepository.findVocabularyIdsByVocabSetId(s.getId());
			int mastered = vIds.isEmpty() ? 0 : (int) vocabLearningRepository.countMasteredInList(userId, vIds);
			return VocabSetSummaryDto.fromEntity(s, wordCount, mastered);
		}).toList();
	}

	@Transactional
	public VocabSetSummaryDto updateVocabSet(Long vocabSetId, Long userId, CreateVocabSetRequest req) {
		VocabSetEntity set = vocabSetRepository.findById(vocabSetId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.VOCAB_SET_NOT_FOUND));
		if (!Objects.equals(set.getTeacherId(), userId)) {
			throw new ApiException(ApiErrorCode.FORBIDDEN);
		}

		set.setTitle(req.title().trim());
		set.setDescription(req.description() != null ? req.description().trim() : null);
		if (req.folderId() != null) {
			if (!vocabFolderRepository.existsByIdAndUserId(req.folderId(), userId)) {
				throw new ApiException(ApiErrorCode.RESOURCE_NOT_FOUND, "Không tìm thấy thư mục");
			}
			set.setFolderId(req.folderId());
		} else {
			set.setFolderId(null);
		}

		if (req.color() != null && !req.color().isBlank()) {
			set.setColor(req.color().trim());
		}
		if (req.isPublic() != null) {
			set.setPublic(req.isPublic());
			if (req.isPublic() && set.getShareCode() == null) {
				set.setShareCode("SET-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
			}
		}

		VocabSetEntity saved = vocabSetRepository.save(set);
		int wordCount = (int) vocabSetItemRepository.countByVocabSetId(saved.getId());
		List<Long> vIds = vocabSetItemRepository.findVocabularyIdsByVocabSetId(saved.getId());
		int mastered = vIds.isEmpty() ? 0 : (int) vocabLearningRepository.countMasteredInList(userId, vIds);
		return VocabSetSummaryDto.fromEntity(saved, wordCount, mastered);
	}

	@Transactional
	public VocabSetSummaryDto toggleShareVocabSet(Long vocabSetId, Long userId) {
		VocabSetEntity set = vocabSetRepository.findById(vocabSetId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.VOCAB_SET_NOT_FOUND));
		if (!Objects.equals(set.getTeacherId(), userId)) {
			throw new ApiException(ApiErrorCode.FORBIDDEN);
		}

		if (set.getShareCode() == null) {
			set.setShareCode("SET-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
			set.setPublic(true);
		} else {
			set.setPublic(!set.isPublic());
		}

		VocabSetEntity saved = vocabSetRepository.save(set);
		int wordCount = (int) vocabSetItemRepository.countByVocabSetId(saved.getId());
		List<Long> vIds = vocabSetItemRepository.findVocabularyIdsByVocabSetId(saved.getId());
		int mastered = vIds.isEmpty() ? 0 : (int) vocabLearningRepository.countMasteredInList(userId, vIds);
		return VocabSetSummaryDto.fromEntity(saved, wordCount, mastered);
	}

	@Transactional
	public VocabSetSummaryDto importSharedVocabSet(Long userId, String shareCode) {
		String cleanCode = shareCode != null ? shareCode.trim() : "";
		VocabSetEntity sourceSet = vocabSetRepository.findByShareCode(cleanCode)
				.orElseThrow(() -> new ApiException(ApiErrorCode.RESOURCE_NOT_FOUND, "Không tìm thấy bộ từ vựng với mã chia sẻ này"));

		VocabSetEntity newSet = new VocabSetEntity(
				userId,
				null,
				sourceSet.getTitle() + " (Đã nhập)",
				sourceSet.getDescription(),
				false,
				sourceSet.getColor()
		);
		VocabSetEntity savedSet = vocabSetRepository.save(newSet);

		List<VocabSetItemEntity> sourceItems = vocabSetItemRepository.findAllByVocabSetIdOrderBySortOrderAsc(sourceSet.getId());
		int order = 1;
		for (VocabSetItemEntity item : sourceItems) {
			VocabSetItemEntity newItem = new VocabSetItemEntity(savedSet, item.getVocabulary(), order++);
			vocabSetItemRepository.save(newItem);
		}

		return VocabSetSummaryDto.fromEntity(savedSet, sourceItems.size(), 0);
	}

	@Transactional
	public BatchAddVocabSetItemsResponse batchSaveWordsToSet(Long userId, BatchSaveWordsRequest req) {
		VocabSetEntity set = vocabSetRepository.findById(req.vocabSetId())
				.orElseThrow(() -> new ApiException(ApiErrorCode.VOCAB_SET_NOT_FOUND));
		if (!Objects.equals(set.getTeacherId(), userId)) {
			throw new ApiException(ApiErrorCode.FORBIDDEN);
		}

		int currentOrder = (int) vocabSetItemRepository.countByVocabSetId(set.getId()) + 1;
		int added = 0;

		for (CreateWordRowDto row : req.words()) {
			String hanzi = row.hanzi().trim();
			String pinyin = (row.pinyin() != null && !row.pinyin().isBlank()) ? row.pinyin().trim() : "";
			String meaning = row.meaning().trim();
			String pos = (row.partOfSpeech() != null && !row.partOfSpeech().isBlank()) ? row.partOfSpeech().trim() : "noun";
			String exSentence = (row.exampleSentence() != null && !row.exampleSentence().isBlank()) ? row.exampleSentence().trim() : "";

			String ownerKey = VocabularyEntity.buildOwnerKey(userId, hanzi, pinyin);
			VocabularyEntity savedVocab = vocabularyRepository.findByOwnerKey(ownerKey)
					.orElseGet(() -> {
						VocabularyEntity vocab = new VocabularyEntity(
								hanzi,
								pinyin,
								meaning,
								pos,
								null,
								exSentence,
								null,
								null,
								null,
								userId
						);
						return vocabularyRepository.save(vocab);
					});

			if (!vocabSetItemRepository.existsByVocabSetIdAndVocabularyId(set.getId(), savedVocab.getId())) {
				VocabSetItemEntity item = new VocabSetItemEntity(set, savedVocab, currentOrder++);
				vocabSetItemRepository.save(item);
				added++;
			}
		}

		return new BatchAddVocabSetItemsResponse(added, req.words().size());
	}

	@Transactional
	public boolean toggleWordMastered(Long userId, Long vocabularyId) {
		UserEntity user = userRepository.findById(userId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.UNAUTHORIZED));
		VocabularyEntity vocab = vocabularyRepository.findById(vocabularyId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.VOCABULARY_NOT_FOUND));

		VocabLearningId id = new VocabLearningId(userId, vocabularyId);
		VocabLearningEntity learning = vocabLearningRepository.findById(id)
				.orElseGet(() -> {
					VocabLearningEntity entity = new VocabLearningEntity(user, vocab, FlashcardResult.REMEMBERED);
					entity.setMastered(false);
					return entity;
				});

		boolean newStatus = !learning.isMastered();
		learning.setMastered(newStatus);
		if (newStatus) {
			learning.setRepetitionLevel(Math.max(3, learning.getRepetitionLevel() != null ? learning.getRepetitionLevel() : 3));
		}
		vocabLearningRepository.save(learning);
		return newStatus;
	}

	@Transactional(readOnly = true)
	public StudentWordsPageResponse getStudentWords(Long userId, Long vocabSetId, String search, String status, int page, int size) {
		List<Long> targetVocabIds;
		if (vocabSetId != null) {
			targetVocabIds = vocabSetItemRepository.findVocabularyIdsByVocabSetId(vocabSetId);
		} else {
			Set<Long> accessibleSetIds = new LinkedHashSet<>();
			vocabSetRepository.findAllByTeacherIdOrderByCreatedAtDesc(userId)
					.forEach(s -> accessibleSetIds.add(s.getId()));
			accessibleSetIds.addAll(
					classVocabSetRepository.findVocabSetIdsForActiveStudent(userId, ClassMemberStatus.ACTIVE));

			Set<Long> combinedVocabIds = new LinkedHashSet<>();
			if (!accessibleSetIds.isEmpty()) {
				combinedVocabIds.addAll(
						vocabSetItemRepository.findDistinctVocabularyIdsByVocabSetIdIn(accessibleSetIds));
			}
			vocabularyRepository.findAllByOwnerIdAndHiddenFalse(userId)
					.forEach(v -> combinedVocabIds.add(v.getId()));
			targetVocabIds = new ArrayList<>(combinedVocabIds);
		}

		if (targetVocabIds.isEmpty()) {
			StudentWordsStatsDto emptyStats = new StudentWordsStatsDto(0, 0, 0, 0);
			return new StudentWordsPageResponse(emptyStats, List.of(), page, 0, 0);
		}

		List<VocabularyEntity> vocabs = vocabularyRepository.findAllById(targetVocabIds).stream()
				.filter(v -> !v.isHidden())
				.toList();
		if (vocabs.isEmpty()) {
			StudentWordsStatsDto emptyStats = new StudentWordsStatsDto(0, 0, 0, 0);
			return new StudentWordsPageResponse(emptyStats, List.of(), page, 0, 0);
		}

		List<Long> visibleVocabIds = vocabs.stream().map(VocabularyEntity::getId).toList();
		long totalWords = visibleVocabIds.size();
		long masteredWords = vocabLearningRepository.countMasteredInList(userId, visibleVocabIds);
		long unmasteredWords = totalWords - masteredWords;
		int progressPercent = totalWords > 0 ? (int) Math.round((double) masteredWords * 100 / totalWords) : 0;
		StudentWordsStatsDto stats = new StudentWordsStatsDto(totalWords, masteredWords, unmasteredWords, progressPercent);

		String cleanSearch = search != null ? search.trim().toLowerCase() : "";
		if (!cleanSearch.isEmpty()) {
			vocabs = vocabs.stream().filter(v ->
					(v.getHanzi() != null && v.getHanzi().toLowerCase().contains(cleanSearch)) ||
					(v.getPinyin() != null && v.getPinyin().toLowerCase().contains(cleanSearch)) ||
					(v.getMeaning() != null && v.getMeaning().toLowerCase().contains(cleanSearch))
			).toList();
		}

		List<VocabLearningEntity> learnings = vocabLearningRepository.findAllById_UserIdAndId_VocabularyIdIn(userId, visibleVocabIds);
		Map<Long, Boolean> masteredMap = learnings.stream()
				.collect(Collectors.toMap(l -> l.getVocabulary().getId(), VocabLearningEntity::isMastered, (a, b) -> a));

		if ("MASTERED".equalsIgnoreCase(status)) {
			vocabs = vocabs.stream().filter(v -> Boolean.TRUE.equals(masteredMap.get(v.getId()))).toList();
		} else if ("UNMASTERED".equalsIgnoreCase(status)) {
			vocabs = vocabs.stream().filter(v -> !Boolean.TRUE.equals(masteredMap.get(v.getId()))).toList();
		}

		int totalElements = vocabs.size();
		int totalPages = (int) Math.ceil((double) totalElements / size);
		int fromIndex = Math.min(page * size, totalElements);
		int toIndex = Math.min(fromIndex + size, totalElements);
		List<VocabularyEntity> pageList = vocabs.subList(fromIndex, toIndex);

		List<StudentVocabWordItemDto> items = pageList.stream().map(v -> new StudentVocabWordItemDto(
				v.getId(),
				v.getHanzi(),
				v.getPinyin(),
				v.getMeaning(),
				v.getPartOfSpeech(),
				v.getAudioUrl(),
				v.getExampleSentence(),
				v.getExamplePinyin(),
				v.getExampleMeaning(),
				Boolean.TRUE.equals(masteredMap.get(v.getId()))
		)).toList();

		return new StudentWordsPageResponse(stats, items, page, totalPages, totalElements);
	}
}
