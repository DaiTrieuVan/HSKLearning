package com.hsk.content.web;

import com.hsk.account.domain.UserEntity;
import com.hsk.account.repository.UserRepository;
import com.hsk.common.api.ApiErrorCode;
import com.hsk.common.api.ApiException;
import com.hsk.content.dto.BatchAddVocabSetItemsRequest;
import com.hsk.content.dto.BatchAddVocabSetItemsResponse;
import com.hsk.content.dto.BatchRemoveVocabSetItemsRequest;
import com.hsk.content.dto.BatchRemoveVocabSetItemsResponse;
import com.hsk.content.dto.BatchSaveWordsRequest;
import com.hsk.content.dto.CreateGrammarPointRequest;
import com.hsk.content.dto.CreateHskLevelRequest;
import com.hsk.content.dto.CreateLessonRequest;
import com.hsk.content.dto.CreateVocabSetRequest;
import com.hsk.content.dto.CreateVocabularyRequest;
import com.hsk.content.dto.GrammarPointResponse;
import com.hsk.content.dto.HskLevelResponse;
import com.hsk.content.dto.ImportVocabularyResult;
import com.hsk.content.dto.LessonResponse;
import com.hsk.content.dto.LessonStudyResponse;
import com.hsk.content.dto.ReorderLessonsRequest;
import com.hsk.content.dto.StudentWordsPageResponse;
import com.hsk.content.dto.UpdateGrammarPointRequest;
import com.hsk.content.dto.UpdateHskLevelRequest;
import com.hsk.content.dto.UpdateLessonRequest;
import com.hsk.content.dto.UpdateVocabularyRequest;
import com.hsk.content.dto.VocabSetResponse;
import com.hsk.content.dto.VocabSetSummaryDto;
import com.hsk.content.dto.VocabularyAudioResponse;
import com.hsk.content.dto.VocabularyResponse;
import com.hsk.content.service.ContentService;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/content")
public class ContentController {

	private final ContentService contentService;
	private final UserRepository userRepository;

	public ContentController(ContentService contentService, UserRepository userRepository) {
		this.contentService = contentService;
		this.userRepository = userRepository;
	}

	private UserEntity requireUser(Principal principal) {
		if (principal == null) {
			throw new ApiException(ApiErrorCode.UNAUTHORIZED);
		}
		return userRepository.findByEmail(principal.getName())
			.orElseThrow(() -> new ApiException(ApiErrorCode.UNAUTHORIZED));
	}

	private boolean isAdmin(Authentication authentication) {
		if (authentication == null) return false;
		return authentication.getAuthorities().stream()
			.anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()) || "ADMIN".equals(a.getAuthority()));
	}

	// ==================== LEVELS ====================

	@GetMapping("/levels")
	public List<HskLevelResponse> getLevels(
			@RequestParam(required = false, defaultValue = "false") boolean includeHidden,
			Authentication authentication) {
		return contentService.getLevels(includeHidden && isAdmin(authentication));
	}

	@GetMapping("/levels/{id}")
	public HskLevelResponse getLevel(@PathVariable Long id) {
		return contentService.getLevelById(id);
	}

	@PostMapping("/levels")
	@PreAuthorize("hasRole('ADMIN')")
	@ResponseStatus(HttpStatus.CREATED)
	public HskLevelResponse createLevel(@Valid @RequestBody CreateHskLevelRequest req) {
		return contentService.createLevel(req);
	}

	@PutMapping("/levels/{id}")
	@PreAuthorize("hasRole('ADMIN')")
	public HskLevelResponse updateLevel(
			@PathVariable Long id,
			@Valid @RequestBody UpdateHskLevelRequest req) {
		return contentService.updateLevel(id, req);
	}

	@PatchMapping("/levels/{id}/visibility")
	@PreAuthorize("hasRole('ADMIN')")
	public HskLevelResponse updateLevelVisibility(
			@PathVariable Long id,
			@RequestParam boolean hidden) {
		return contentService.updateLevelVisibility(id, hidden);
	}

	// ==================== LESSONS ====================

	@GetMapping("/levels/{levelId}/lessons")
	public List<LessonResponse> getLessons(
			@PathVariable Long levelId,
			@RequestParam(required = false, defaultValue = "false") boolean includeHidden,
			Authentication authentication) {
		return contentService.getLessonsByLevel(levelId, includeHidden && isAdmin(authentication));
	}

	@GetMapping("/lessons/{lessonId}")
	public LessonResponse getLesson(@PathVariable Long lessonId, Authentication authentication) {
		return contentService.getLessonById(lessonId, isAdmin(authentication));
	}

	@GetMapping("/lessons/{lessonId}/study")
	public LessonStudyResponse getLessonStudy(@PathVariable Long lessonId, Authentication authentication) {
		return contentService.getLessonStudyContent(lessonId, isAdmin(authentication));
	}

	@PostMapping("/lessons")
	@PreAuthorize("hasRole('ADMIN')")
	@ResponseStatus(HttpStatus.CREATED)
	public LessonResponse createLesson(@Valid @RequestBody CreateLessonRequest req, Principal principal) {
		UserEntity user = requireUser(principal);
		return contentService.createLesson(req, user.getId());
	}

	@PutMapping("/lessons/{lessonId}")
	@PreAuthorize("hasRole('ADMIN')")
	public LessonResponse updateLesson(
			@PathVariable Long lessonId,
			@Valid @RequestBody UpdateLessonRequest req,
			Principal principal) {
		requireUser(principal);
		return contentService.updateLesson(lessonId, req);
	}

	@DeleteMapping("/lessons/{lessonId}")
	@PreAuthorize("hasRole('ADMIN')")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void deleteLesson(@PathVariable Long lessonId, Principal principal) {
		requireUser(principal);
		contentService.hideLesson(lessonId);
	}

	@PutMapping("/levels/{levelId}/lessons/reorder")
	@PreAuthorize("hasRole('ADMIN')")
	public List<LessonResponse> reorderLessons(
			@PathVariable Long levelId,
			@Valid @RequestBody ReorderLessonsRequest req) {
		return contentService.reorderLessons(levelId, req.orderedLessonIds());
	}

	// ==================== VOCABULARIES ====================

	@GetMapping("/vocabularies")
	public List<VocabularyResponse> getVocabularies(
			@RequestParam(required = false) String query,
			Principal principal) {
		Long userId = null;
		if (principal != null) {
			userId = userRepository.findByEmail(principal.getName()).map(UserEntity::getId).orElse(null);
		}
		return contentService.getAccessibleVocabularies(userId, query);
	}

	@GetMapping("/lessons/{lessonId}/vocabularies")
	public List<VocabularyResponse> getLessonVocabularies(@PathVariable Long lessonId, Authentication authentication) {
		return contentService.getLessonVocabularies(lessonId, isAdmin(authentication));
	}

	@PostMapping("/vocabularies")
	@PreAuthorize("hasRole('TEACHER') or hasRole('ADMIN')")
	@ResponseStatus(HttpStatus.CREATED)
	public VocabularyResponse createVocabulary(
			@Valid @RequestBody CreateVocabularyRequest req,
			Principal principal,
			Authentication authentication) {
		UserEntity user = requireUser(principal);
		return contentService.createVocabulary(req, user.getId(), isAdmin(authentication));
	}

	@PutMapping("/vocabularies/{id}")
	@PreAuthorize("hasRole('TEACHER') or hasRole('ADMIN')")
	public VocabularyResponse updateVocabulary(
			@PathVariable Long id,
			@Valid @RequestBody UpdateVocabularyRequest req,
			Principal principal,
			Authentication authentication) {
		UserEntity user = requireUser(principal);
		return contentService.updateVocabulary(id, req, user.getId(), isAdmin(authentication));
	}

	@DeleteMapping("/vocabularies/{id}")
	@PreAuthorize("hasRole('TEACHER') or hasRole('ADMIN')")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void deleteVocabulary(@PathVariable Long id, Principal principal, Authentication authentication) {
		UserEntity user = requireUser(principal);
		contentService.hideOrDeleteVocabulary(id, user.getId(), isAdmin(authentication));
	}

	@PostMapping("/lessons/{lessonId}/vocabularies/{vocabularyId}")
	@PreAuthorize("hasRole('ADMIN')")
	@ResponseStatus(HttpStatus.CREATED)
	public void addVocabularyToLesson(
			@PathVariable Long lessonId,
			@PathVariable Long vocabularyId,
			@RequestParam(required = false) Integer sortOrder,
			Principal principal) {
		requireUser(principal);
		contentService.addVocabularyToLesson(lessonId, vocabularyId, sortOrder);
	}

	@PostMapping("/lessons/{lessonId}/vocabularies/create-or-add")
	@PreAuthorize("hasRole('ADMIN')")
	@ResponseStatus(HttpStatus.CREATED)
	public VocabularyResponse createOrAddVocabularyToLesson(
			@PathVariable Long lessonId,
			@Valid @RequestBody CreateVocabularyRequest req,
			Principal principal) {
		UserEntity user = requireUser(principal);
		return contentService.createOrAddVocabularyToLesson(lessonId, req, user.getId());
	}

	@DeleteMapping("/lessons/{lessonId}/vocabularies/{vocabularyId}")
	@PreAuthorize("hasRole('ADMIN')")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void removeVocabularyFromLesson(
			@PathVariable Long lessonId,
			@PathVariable Long vocabularyId,
			Principal principal) {
		requireUser(principal);
		contentService.removeVocabularyFromLesson(lessonId, vocabularyId);
	}

	// ==================== AUDIO UPLOAD ====================

	@PostMapping("/audio")
	@PreAuthorize("hasRole('TEACHER') or hasRole('ADMIN')")
	public Map<String, String> uploadAudio(@RequestParam("file") MultipartFile file, Principal principal) {
		requireUser(principal);
		String audioUrl = contentService.uploadAudio(file);
		return Map.of("audioUrl", audioUrl);
	}

	@GetMapping("/vocabularies/{id}/audio")
	public VocabularyAudioResponse getVocabularyAudio(@PathVariable Long id) {
		return contentService.getVocabularyAudio(id);
	}

	// ==================== BULK IMPORT ====================

	@PostMapping("/vocabularies/import")
	@PreAuthorize("hasRole('TEACHER') or hasRole('ADMIN')")
	public ImportVocabularyResult importVocabularies(
			@RequestParam("file") MultipartFile file,
			@RequestParam(required = false) Long levelId,
			@RequestParam(required = false, defaultValue = "false") boolean isPrivate,
			Principal principal,
			Authentication authentication) {
		UserEntity user = requireUser(principal);
		return contentService.importVocabularies(file, levelId, user.getId(), isPrivate, isAdmin(authentication));
	}

	// ==================== GRAMMAR ====================

	@GetMapping("/lessons/{lessonId}/grammar")
	public List<GrammarPointResponse> getGrammarPoints(@PathVariable Long lessonId, Authentication authentication) {
		return contentService.getGrammarPointsByLesson(lessonId, isAdmin(authentication));
	}

	@PostMapping("/lessons/{lessonId}/grammar")
	@PreAuthorize("hasRole('ADMIN')")
	@ResponseStatus(HttpStatus.CREATED)
	public GrammarPointResponse createGrammarPoint(
			@PathVariable Long lessonId,
			@Valid @RequestBody CreateGrammarPointRequest req,
			Principal principal) {
		requireUser(principal);
		return contentService.createGrammarPoint(lessonId, req);
	}

	@PutMapping("/grammar/{id}")
	@PreAuthorize("hasRole('ADMIN')")
	public GrammarPointResponse updateGrammarPoint(
			@PathVariable Long id,
			@Valid @RequestBody UpdateGrammarPointRequest req,
			Principal principal) {
		requireUser(principal);
		return contentService.updateGrammarPoint(id, req);
	}

	@DeleteMapping("/grammar/{id}")
	@PreAuthorize("hasRole('ADMIN')")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void deleteGrammarPoint(@PathVariable Long id, Principal principal) {
		requireUser(principal);
		contentService.deleteGrammarPoint(id);
	}

	// ==================== VOCAB SETS ====================

	@GetMapping("/vocab-sets")
	public List<VocabSetResponse> getMyVocabSets(Principal principal) {
		UserEntity user = requireUser(principal);
		return contentService.getTeacherVocabSets(user.getId());
	}

	@PostMapping("/vocab-sets")
	@ResponseStatus(HttpStatus.CREATED)
	public VocabSetResponse createVocabSet(
			@Valid @RequestBody CreateVocabSetRequest req,
			Principal principal) {
		UserEntity user = requireUser(principal);
		return contentService.createVocabSet(req, user.getId());
	}

	@PostMapping("/classes/{classId}/vocab-sets/{vocabSetId}")
	@ResponseStatus(HttpStatus.CREATED)
	public void assignVocabSetToClass(
			@PathVariable Long classId,
			@PathVariable Long vocabSetId,
			Principal principal) {
		UserEntity user = requireUser(principal);
		contentService.assignVocabSetToClass(classId, vocabSetId, user.getId());
	}

	@DeleteMapping("/classes/{classId}/vocab-sets/{vocabSetId}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void unassignVocabSetFromClass(
			@PathVariable Long classId,
			@PathVariable Long vocabSetId,
			Principal principal) {
		UserEntity user = requireUser(principal);
		contentService.unassignVocabSetFromClass(classId, vocabSetId, user.getId());
	}

	@GetMapping("/vocabularies/my-private")
	public List<VocabularyResponse> getMyPrivateVocabularies(Principal principal) {
		UserEntity user = requireUser(principal);
		return contentService.getTeacherPrivateVocabularies(user.getId());
	}

	@GetMapping("/vocabularies/my-private/search")
	public Page<VocabularyResponse> searchMyPrivateVocabularies(
			@RequestParam(required = false) String keyword,
			@RequestParam(required = false) String partOfSpeech,
			@RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "20") int size,
			@RequestParam(defaultValue = "id") String sortBy,
			@RequestParam(defaultValue = "desc") String sortDir,
			Principal principal) {
		UserEntity user = requireUser(principal);
		String safeSortBy = switch (sortBy) {
			case "hanzi" -> "hanzi";
			case "pinyin" -> "pinyin";
			case "createdAt" -> "createdAt";
			default -> "id";
		};
		Sort sort = sortDir.equalsIgnoreCase("asc") ? Sort.by(safeSortBy).ascending() : Sort.by(safeSortBy).descending();
		Pageable pageable = PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 100), sort);
		return contentService.searchTeacherPrivateVocabularies(user.getId(), keyword, partOfSpeech, pageable);
	}

	@GetMapping("/classes/{classId}/vocab-sets")
	public List<VocabSetResponse> getClassVocabSets(@PathVariable Long classId, Principal principal) {
		UserEntity user = requireUser(principal);
		return contentService.getClassVocabSets(classId, user.getId());
	}

	@GetMapping("/vocab-sets/{vocabSetId}/vocabularies")
	public List<VocabularyResponse> getVocabSetItems(
			@PathVariable Long vocabSetId,
			Principal principal) {
		UserEntity user = requireUser(principal);
		return contentService.getVocabSetItems(vocabSetId, user.getId());
	}

	@PostMapping("/vocab-sets/{vocabSetId}/vocabularies/{vocabularyId}")
	@ResponseStatus(HttpStatus.CREATED)
	public void addVocabularyToVocabSet(
			@PathVariable Long vocabSetId,
			@PathVariable Long vocabularyId,
			Principal principal) {
		UserEntity user = requireUser(principal);
		contentService.addVocabularyToVocabSet(vocabSetId, vocabularyId, user.getId());
	}

	@PostMapping("/vocab-sets/{vocabSetId}/vocabularies/batch")
	@ResponseStatus(HttpStatus.CREATED)
	public BatchAddVocabSetItemsResponse addVocabulariesBatchToVocabSet(
			@PathVariable Long vocabSetId,
			@Valid @RequestBody BatchAddVocabSetItemsRequest request,
			Principal principal) {
		UserEntity user = requireUser(principal);
		return contentService.addVocabulariesBatchToVocabSet(vocabSetId, request.vocabularyIds(), user.getId());
	}

	@DeleteMapping("/vocab-sets/{vocabSetId}/vocabularies/{vocabularyId}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void removeVocabularyFromVocabSet(
			@PathVariable Long vocabSetId,
			@PathVariable Long vocabularyId,
			Principal principal) {
		UserEntity user = requireUser(principal);
		contentService.removeVocabularyFromVocabSet(vocabSetId, vocabularyId, user.getId());
	}

	@PostMapping("/vocab-sets/{vocabSetId}/vocabularies/batch-remove")
	public BatchRemoveVocabSetItemsResponse removeVocabulariesBatchFromVocabSet(
			@PathVariable Long vocabSetId,
			@Valid @RequestBody BatchRemoveVocabSetItemsRequest request,
			Principal principal) {
		UserEntity user = requireUser(principal);
		return contentService.removeVocabulariesBatchFromVocabSet(vocabSetId, request.vocabularyIds(), user.getId());
	}

	@DeleteMapping("/vocab-sets/{vocabSetId}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void deleteVocabSet(
			@PathVariable Long vocabSetId,
			Principal principal) {
		UserEntity user = requireUser(principal);
		contentService.deleteVocabSet(vocabSetId, user.getId());
	}

	// ==================== STUDENT VOCAB SETS & WORDS (HTT-VOCAB-SETS-WORDS) ====================

	@GetMapping("/vocab-sets/my-sets")
	public List<VocabSetSummaryDto> getMyVocabSetsSummary(
			@RequestParam(required = false) Long folderId,
			Principal principal) {
		UserEntity user = requireUser(principal);
		return contentService.getMyVocabSets(user.getId(), folderId);
	}

	@GetMapping("/vocab-sets/practice-accessible")
	public List<VocabSetSummaryDto> getPracticeAccessibleVocabSets(Principal principal) {
		UserEntity user = requireUser(principal);
		return contentService.getPracticeAccessibleVocabSets(user.getId());
	}

	@GetMapping("/vocab-sets/community")
	public List<VocabSetSummaryDto> getCommunityVocabSets(Principal principal) {
		UserEntity user = requireUser(principal);
		return contentService.getCommunityVocabSets(user.getId());
	}

	@PutMapping("/vocab-sets/{vocabSetId}")
	public VocabSetSummaryDto updateVocabSet(
			@PathVariable Long vocabSetId,
			@Valid @RequestBody CreateVocabSetRequest req,
			Principal principal) {
		UserEntity user = requireUser(principal);
		return contentService.updateVocabSet(vocabSetId, user.getId(), req);
	}

	@PostMapping("/vocab-sets/{vocabSetId}/share")
	public VocabSetSummaryDto toggleShareVocabSet(
			@PathVariable Long vocabSetId,
			Principal principal) {
		UserEntity user = requireUser(principal);
		return contentService.toggleShareVocabSet(vocabSetId, user.getId());
	}

	@PostMapping("/vocab-sets/import-shared")
	public VocabSetSummaryDto importSharedVocabSet(
			@RequestParam String shareCode,
			Principal principal) {
		UserEntity user = requireUser(principal);
		return contentService.importSharedVocabSet(user.getId(), shareCode);
	}

	@PostMapping("/vocabularies/batch-save")
	@ResponseStatus(HttpStatus.CREATED)
	public BatchAddVocabSetItemsResponse batchSaveWordsToSet(
			@Valid @RequestBody BatchSaveWordsRequest req,
			Principal principal) {
		UserEntity user = requireUser(principal);
		return contentService.batchSaveWordsToSet(user.getId(), req);
	}

	@PostMapping("/vocabularies/{vocabularyId}/toggle-mastered")
	public Map<String, Object> toggleWordMastered(
			@PathVariable Long vocabularyId,
			Principal principal) {
		UserEntity user = requireUser(principal);
		boolean mastered = contentService.toggleWordMastered(user.getId(), vocabularyId);
		return Map.of("vocabularyId", vocabularyId, "isMastered", mastered);
	}

	@GetMapping("/vocabularies/my-words")
	public StudentWordsPageResponse getMyWords(
			@RequestParam(required = false) Long vocabSetId,
			@RequestParam(required = false) String search,
			@RequestParam(required = false) String status,
			@RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "20") int size,
			Principal principal) {
		UserEntity user = requireUser(principal);
		return contentService.getStudentWords(user.getId(), vocabSetId, search, status, page, size);
	}
}
