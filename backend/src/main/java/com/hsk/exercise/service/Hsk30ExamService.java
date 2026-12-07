package com.hsk.exercise.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hsk.account.domain.RoleCode;
import com.hsk.account.domain.UserEntity;
import com.hsk.account.repository.UserRepository;
import com.hsk.account.repository.UserRoleRepository;
import com.hsk.assignment.domain.AssignmentEntity;
import com.hsk.assignment.domain.AssignmentStatus;
import com.hsk.assignment.domain.AssignmentStudentOverrideEntity;
import com.hsk.assignment.domain.AssignmentSubmissionEntity;
import com.hsk.assignment.dto.StudentAnswerItemDto;
import com.hsk.assignment.repository.AssignmentRepository;
import com.hsk.assignment.repository.AssignmentStudentOverrideRepository;
import com.hsk.assignment.repository.AssignmentSubmissionRepository;
import com.hsk.classroom.domain.ClassMemberEntity;
import com.hsk.classroom.domain.ClassMemberStatus;
import com.hsk.classroom.repository.ClassMemberRepository;
import com.hsk.common.api.ApiErrorCode;
import com.hsk.common.api.ApiException;
import com.hsk.exercise.domain.ExamDifficultyLevel;
import com.hsk.exercise.domain.ExerciseEntity;
import com.hsk.exercise.domain.ExerciseQuestionEntity;
import com.hsk.exercise.domain.ExerciseSectionEntity;
import com.hsk.exercise.domain.ExerciseStatus;
import com.hsk.exercise.domain.ExerciseType;
import com.hsk.exercise.domain.QuestionGroupEntity;
import com.hsk.exercise.dto.hsk30.CreateHsk30ExamFromTemplateRequest;
import com.hsk.exercise.dto.hsk30.Hsk30ExamDetailResponse;
import com.hsk.exercise.dto.hsk30.Hsk30ExamListItemDto;
import com.hsk.exercise.dto.hsk30.Hsk30ExamResultResponse;
import com.hsk.exercise.dto.hsk30.Hsk30GradedPartDto;
import com.hsk.exercise.dto.hsk30.Hsk30GradedQuestionDto;
import com.hsk.exercise.dto.hsk30.Hsk30GradedSectionDto;
import com.hsk.exercise.dto.hsk30.Hsk30PartItemDto;
import com.hsk.exercise.dto.hsk30.Hsk30QuestionItemDto;
import com.hsk.exercise.dto.hsk30.Hsk30QuestionOptionDto;
import com.hsk.exercise.dto.hsk30.Hsk30SectionItemDto;
import com.hsk.exercise.dto.hsk30.Hsk30SharedOptionItem;
import com.hsk.exercise.dto.hsk30.Hsk30SpeakingTranscribeResponse;
import com.hsk.exercise.dto.hsk30.Hsk30StudentAnswerDto;
import com.hsk.exercise.dto.hsk30.Hsk30SubmitExamRequest;
import com.hsk.exercise.dto.hsk30.Hsk30TemplateSummaryDto;
import com.hsk.exercise.dto.hsk30.UpdateHsk30ExamRequest;
import com.hsk.exercise.dto.hsk30.UpdateHsk30OptionRequest;
import com.hsk.exercise.dto.hsk30.UpdateHsk30PartRequest;
import com.hsk.exercise.dto.hsk30.UpdateHsk30QuestionRequest;
import com.hsk.exercise.repository.ExerciseQuestionRepository;
import com.hsk.exercise.repository.ExerciseRepository;
import com.hsk.exercise.repository.ExerciseSectionRepository;
import com.hsk.exercise.repository.QuestionGroupRepository;
import com.hsk.learning.service.StreakService;
import com.hsk.learning.service.XpLevelService;
import com.hsk.pronunciation.port.PronunciationAssessmentProvider;
import com.hsk.pronunciation.port.PronunciationAssessmentResult;
import com.hsk.question.domain.QuestionEntity;
import com.hsk.question.domain.QuestionOptionEntity;
import com.hsk.question.domain.QuestionType;
import com.hsk.question.repository.QuestionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.CompletableFuture;

@Service
public class Hsk30ExamService {

	private static final Logger log = LoggerFactory.getLogger(Hsk30ExamService.class);
	private static final long MAX_SPEAKING_AUDIO_BYTES = 10L * 1024 * 1024;
	private static final double MIN_SPEAKING_SECONDS = 0.5;
	private static final double MAX_SPEAKING_SECONDS = 135.0;
	private static final BigDecimal DEFAULT_SPEAKING_PASSING_SCORE = BigDecimal.valueOf(60.00).setScale(2, RoundingMode.HALF_UP);
	private static final Set<String> ALLOWED_SPEAKING_MIMES = Set.of(
			"audio/webm", "audio/ogg", "audio/wav", "audio/x-wav", "audio/wave",
			"audio/mpeg", "audio/mp3", "audio/mp4", "audio/m4a", "audio/aac",
			"audio/flac", "audio/x-m4a", "application/octet-stream"
	);
	private static final Set<String> ALLOWED_SPEAKING_EXTS = Set.of(
			".webm", ".ogg", ".wav", ".mp3", ".m4a", ".aac", ".flac"
	);

	private final ExerciseRepository exerciseRepository;
	private final ExerciseSectionRepository exerciseSectionRepository;
	private final QuestionGroupRepository questionGroupRepository;
	private final ExerciseQuestionRepository exerciseQuestionRepository;
	private final QuestionRepository questionRepository;
	private final UserRepository userRepository;
	private final UserRoleRepository userRoleRepository;
	private final AssignmentRepository assignmentRepository;
	private final AssignmentSubmissionRepository assignmentSubmissionRepository;
	private final AssignmentStudentOverrideRepository assignmentStudentOverrideRepository;
	private final ClassMemberRepository classMemberRepository;
	private final XpLevelService xpLevelService;
	private final StreakService streakService;
	private final HskWritingAiGrader writingAiGrader;
	private final HskSpeakingAiGrader speakingAiGrader;
	private final PronunciationAssessmentProvider pronunciationProvider;
	private final String speakingTokenSecret;
	private final TransactionTemplate readTx;
	private final TransactionTemplate writeTx;
	private final ObjectMapper objectMapper;

	public Hsk30ExamService(
			ExerciseRepository exerciseRepository,
			ExerciseSectionRepository exerciseSectionRepository,
			QuestionGroupRepository questionGroupRepository,
			ExerciseQuestionRepository exerciseQuestionRepository,
			QuestionRepository questionRepository,
			UserRepository userRepository,
			UserRoleRepository userRoleRepository,
			AssignmentRepository assignmentRepository,
			AssignmentSubmissionRepository assignmentSubmissionRepository,
			AssignmentStudentOverrideRepository assignmentStudentOverrideRepository,
			ClassMemberRepository classMemberRepository,
			XpLevelService xpLevelService,
			StreakService streakService,
			HskWritingAiGrader writingAiGrader,
			HskSpeakingAiGrader speakingAiGrader,
			PronunciationAssessmentProvider pronunciationProvider,
			PlatformTransactionManager transactionManager,
			@Value("${app.jwt.secret:${JWT_SECRET:hsk-dev-speaking-hmac-secret-2026}}") String speakingTokenSecret
	) {
		this.exerciseRepository = exerciseRepository;
		this.exerciseSectionRepository = exerciseSectionRepository;
		this.questionGroupRepository = questionGroupRepository;
		this.exerciseQuestionRepository = exerciseQuestionRepository;
		this.questionRepository = questionRepository;
		this.userRepository = userRepository;
		this.userRoleRepository = userRoleRepository;
		this.assignmentRepository = assignmentRepository;
		this.assignmentSubmissionRepository = assignmentSubmissionRepository;
		this.assignmentStudentOverrideRepository = assignmentStudentOverrideRepository;
		this.classMemberRepository = classMemberRepository;
		this.xpLevelService = xpLevelService;
		this.streakService = streakService;
		this.writingAiGrader = writingAiGrader;
		this.speakingAiGrader = speakingAiGrader;
		this.pronunciationProvider = pronunciationProvider;
		this.speakingTokenSecret = (speakingTokenSecret != null && !speakingTokenSecret.isBlank())
				? speakingTokenSecret
				: "hsk-dev-speaking-hmac-secret-2026";
		this.readTx = new TransactionTemplate(transactionManager);
		this.readTx.setReadOnly(true);
		this.writeTx = new TransactionTemplate(transactionManager);
		this.objectMapper = new ObjectMapper();
	}

	private boolean isUserAdmin(Long userId) {
		return userId != null && userRoleRepository.existsByUser_IdAndRole_Code(userId, RoleCode.ADMIN);
	}

	private void assertCanAccessForTakeOrSubmit(Long viewerId, ExerciseEntity exercise) {
		boolean viewerIsAdmin = isUserAdmin(viewerId);
		boolean viewerIsOwner = viewerId != null && Objects.equals(exercise.getOwnerId(), viewerId);
		if (viewerIsAdmin || viewerIsOwner) {
			return;
		}
		if (exercise.getStatus() != ExerciseStatus.READY) {
			throw new ApiException(ApiErrorCode.FORBIDDEN, "Đề thi này đang ở trạng thái bản nháp, chưa mở cho học sinh");
		}
		boolean ownerIsAdmin = isUserAdmin(exercise.getOwnerId());
		if (ownerIsAdmin) {
			return;
		}
		boolean hasClassAccess = viewerId != null
				&& assignmentRepository.existsActiveAssignmentAccessForStudent(viewerId, exercise.getId());
		if (!hasClassAccess) {
			throw new ApiException(ApiErrorCode.FORBIDDEN, "Đề thi này của giáo viên chỉ mở cho học sinh trong lớp được giao bài");
		}
	}

	/**
	 * Danh sách khung mẫu đề thi chuẩn HSK đang hỗ trợ khởi tạo nhanh.
	 */
	public List<Hsk30TemplateSummaryDto> getTemplates() {
		return HskExamTemplateBlueprint.getAllBlueprints().stream()
				.map(HskExamTemplateBlueprint.ExamBlueprint::toSummaryDto)
				.toList();
	}

	/**
	 * Lấy danh sách các đề thi HSK 3.0 theo phạm vi quyền rõ ràng:
	 * - Học sinh (includeDrafts=false): CHỈ thấy đề READY của ADMIN (kho đề chung toàn hệ thống).
	 * - Giáo viên (includeDrafts=true, !isAdmin): CHỈ thấy đề do chính mình tạo.
	 * - Admin (includeDrafts=true, isAdmin): thấy toàn bộ kho đề của ADMIN.
	 */
	@Transactional(readOnly = true)
	public List<Hsk30ExamListItemDto> getHskExams(Integer hskLevel, boolean includeDrafts, Long viewerId, boolean isAdmin) {
		return getHskExams(hskLevel, includeDrafts, viewerId, isAdmin, null);
	}

	@Transactional(readOnly = true)
	public List<Hsk30ExamListItemDto> getHskExams(
			Integer hskLevel,
			boolean includeDrafts,
			Long viewerId,
			boolean isAdmin,
			ExamDifficultyLevel difficultyLevel
	) {
		List<ExerciseEntity> exercises;
		if (includeDrafts && viewerId != null) {
			exercises = isAdmin
					? exerciseRepository.findAdminHskExams("HSK_3_0", hskLevel, difficultyLevel)
					: exerciseRepository.findTeacherOwnHskExams("HSK_3_0", hskLevel, viewerId, difficultyLevel);
		} else {
			exercises = exerciseRepository.findSystemPublicHskExams("HSK_3_0", hskLevel, difficultyLevel);
		}

		List<Hsk30ExamListItemDto> result = new ArrayList<>();
		for (ExerciseEntity ex : exercises) {
			int totalQuestions = ex.getQuestions() != null ? ex.getQuestions().size() : 0;
			result.add(new Hsk30ExamListItemDto(
					ex.getId(),
					ex.getTitle(),
					ex.getDescription(),
					ex.getHskLevel(),
					ex.getHskStandard(),
					ex.getDifficultyLevel(),
					ex.getStatus(),
					ex.getOwnerId(),
					ex.getTimeLimitMinutes(),
					ex.getTotalPoints(),
					ex.getPassingScore(),
					totalQuestions,
					ex.getCreatedAt()
			));
		}
		return result;
	}

	/**
	 * Khởi tạo một đề thi HSK 3.0 mới từ khung mẫu chuẩn (mặc định trạng thái DRAFT để giáo viên thêm ảnh/audio và hoàn thiện câu hỏi).
	 */
	@Transactional
	public Hsk30ExamDetailResponse createExamFromTemplate(Long teacherId, CreateHsk30ExamFromTemplateRequest request) {
		boolean includeSpeaking = request.includeSpeaking() == null || request.includeSpeaking();
		HskExamTemplateBlueprint.ExamBlueprint blueprint = HskExamTemplateBlueprint.findByLevel(request.hskLevel(), includeSpeaking)
				.orElseThrow(() -> new ApiException(
						ApiErrorCode.VALIDATION_FAILED,
						"Hiện hệ thống mới hỗ trợ khung mẫu chuẩn HSK 1, HSK 2, HSK 3 và HSK 4 (bản 3.0). Các cấp độ khác sẽ sớm được bổ sung."
				));

		int timeLimit = request.timeLimitMinutes() != null ? request.timeLimitMinutes() : blueprint.timeLimitMinutes();
		BigDecimal passingScore = request.passingScore() != null ? request.passingScore() : blueprint.passingScore();
		String description = (request.description() != null && !request.description().isBlank())
				? request.description().trim()
				: blueprint.defaultDescription();

		ExerciseEntity exam = new ExerciseEntity();
		exam.setOwnerId(teacherId);
		exam.setTitle(request.title().trim());
		exam.setDescription(description);
		exam.setExerciseType(ExerciseType.MOCK_EXAM);
		exam.setStatus(ExerciseStatus.DRAFT);
		exam.setHskLevel(blueprint.hskLevel());
		exam.setHskStandard(blueprint.hskStandard());
		exam.setDifficultyLevel(request.difficultyLevel() != null ? request.difficultyLevel() : ExamDifficultyLevel.STANDARD);
		exam.setTimeLimitMinutes(timeLimit);
		exam.setTotalPoints(blueprint.totalPoints());
		exam.setPassingScore(passingScore);
		exerciseRepository.save(exam);

		if (request.prefillSampleContent() && blueprint.hskLevel() == 1) {
			populateSampleHsk1Structure(teacherId, exam);
			return getExamDetail(exam.getId(), false);
		}

		// Tạo khung đề trống chuẩn HSK sẵn các kỹ năng, phần nhỏ và khung câu hỏi
		for (HskExamTemplateBlueprint.SectionBlueprint secBp : blueprint.sections()) {
			ExerciseSectionEntity section = new ExerciseSectionEntity(exam, secBp.name(), secBp.sortOrder());
			exerciseSectionRepository.save(section);

			for (HskExamTemplateBlueprint.PartBlueprint partBp : secBp.parts()) {
				String initialSharedData = buildEmptySharedDataJson(partBp);
				boolean isWritingPart = HskExamTemplateBlueprint.isWritingFormat(partBp.formatCode());
				boolean isSpeakingPart = HskExamTemplateBlueprint.isSpeakingFormat(partBp.formatCode());
				QuestionGroupEntity group = new QuestionGroupEntity(
						section,
						partBp.partNumber(),
						partBp.title(),
						partBp.instruction(),
						partBp.formatCode(),
						initialSharedData
				);
				questionGroupRepository.save(group);

				for (int i = 0; i < partBp.questionCount(); i++) {
					int questionNumber = partBp.startQuestionNumber() + i;
					QuestionEntity q = new QuestionEntity();
					q.setOwnerId(teacherId);
					q.setType((isWritingPart || isSpeakingPart) ? QuestionType.FILL : QuestionType.MCQ);
					q.setHskLevel(blueprint.hskLevel());
					q.setContent("");
					q.setExplanation("");
					q.setPayload(isSpeakingPart
							? buildSpeakingQuestionPayload(null, null, null, null, List.of(), partBp.prepSeconds(), partBp.speakSeconds())
							: isWritingPart
								? buildWritingQuestionPayload(null, null, null, List.of(), true, partBp.minChars() > 0 ? partBp.minChars() : null)
								: buildQuestionPayload(null, null, null));

					if (!isWritingPart && !isSpeakingPart && partBp.optionCount() > 0) {
						for (int optIdx = 0; optIdx < partBp.optionCount(); optIdx++) {
							String label = String.valueOf((char) ('A' + optIdx));
							String initialOptContent = partBp.optionHasImage() ? label : "";
							QuestionOptionEntity opt = new QuestionOptionEntity(initialOptContent, false, optIdx + 1, null);
							opt.setQuestion(q);
							q.getOptions().add(opt);
						}
					}

					questionRepository.save(q);
					ExerciseQuestionEntity eq = new ExerciseQuestionEntity(
							exam, section, group, q, partBp.pointsForIndex(i), questionNumber
					);
					exerciseQuestionRepository.save(eq);
				}
			}
		}

		return getExamDetail(exam.getId(), false);
	}

	/**
	 * Lưu nháp hoặc xuất bản đề thi HSK 3.0 đã chỉnh sửa (chỉ giáo viên sở hữu hoặc ADMIN).
	 */
	@Transactional
	public Hsk30ExamDetailResponse updateExam(Long teacherId, boolean isAdmin, Long examId, UpdateHsk30ExamRequest request) {
		ExerciseEntity exam = exerciseRepository.findById(examId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.RESOURCE_NOT_FOUND, "Không tìm thấy đề thi HSK 3.0"));

		if (!isAdmin && !Objects.equals(exam.getOwnerId(), teacherId)) {
			throw new ApiException(ApiErrorCode.FORBIDDEN, "Bạn không có quyền chỉnh sửa đề thi này");
		}

		exam.setTitle(request.title().trim());
		exam.setDescription(request.description() != null ? request.description().trim() : null);
		if (request.timeLimitMinutes() != null) {
			exam.setTimeLimitMinutes(request.timeLimitMinutes());
		}
		if (request.passingScore() != null) {
			exam.setPassingScore(request.passingScore());
		}
		if (request.difficultyLevel() != null) {
			exam.setDifficultyLevel(request.difficultyLevel());
		}

		List<ExerciseSectionEntity> sections = exerciseSectionRepository.findByExercise_IdOrderBySortOrderAsc(examId);
		Map<Long, QuestionGroupEntity> groupById = new HashMap<>();
		for (ExerciseSectionEntity sec : sections) {
			for (QuestionGroupEntity grp : questionGroupRepository.findBySection_IdOrderByPartNumberAsc(sec.getId())) {
				groupById.put(grp.getId(), grp);
			}
		}

		List<ExerciseQuestionEntity> eqList = new ArrayList<>(exerciseQuestionRepository.findByExerciseIdWithDetails(examId));
		Map<Long, ExerciseQuestionEntity> eqByQuestionId = new HashMap<>();
		Map<Long, List<ExerciseQuestionEntity>> existingByGroupId = new HashMap<>();
		for (ExerciseQuestionEntity eq : eqList) {
			if (eq.getQuestion() != null) {
				eqByQuestionId.put(eq.getQuestion().getId(), eq);
			}
			if (eq.getGroup() != null) {
				existingByGroupId.computeIfAbsent(eq.getGroup().getId(), k -> new ArrayList<>()).add(eq);
			}
		}

		Map<Long, List<ExerciseQuestionEntity>> orderedGroupQuestions = new LinkedHashMap<>();
		for (Map.Entry<Long, List<ExerciseQuestionEntity>> entry : existingByGroupId.entrySet()) {
			orderedGroupQuestions.put(entry.getKey(), new ArrayList<>(entry.getValue()));
		}

		List<ExerciseQuestionEntity> toDeleteEqs = new ArrayList<>();

		if (request.parts() != null) {
			for (UpdateHsk30PartRequest partReq : request.parts()) {
				if (partReq.groupId() == null) continue;
				QuestionGroupEntity grp = groupById.get(partReq.groupId());
				if (grp == null) {
					throw new ApiException(ApiErrorCode.VALIDATION_FAILED, "Phần thi không thuộc đề thi hiện tại");
				}

				if (partReq.title() != null && !partReq.title().isBlank()) {
					grp.setTitle(partReq.title().trim());
				}
				if (partReq.instruction() != null) {
					grp.setInstruction(partReq.instruction().trim());
				}
				if (partReq.sharedOptions() != null || partReq.passage() != null) {
					grp.setSharedData(buildSharedDataJson(partReq.sharedOptions(), partReq.passage()));
				}
				questionGroupRepository.save(grp);

				if (partReq.questions() != null) {
					boolean isWritingPart = HskExamTemplateBlueprint.isWritingFormat(grp.getFormatCode());
					boolean isSpeakingPart = HskExamTemplateBlueprint.isSpeakingFormat(grp.getFormatCode());
					BigDecimal fallbackPoints = defaultPointsForPart(exam.getHskLevel(), grp.getFormatCode(), isWritingPart);
					Set<Long> keptEqIds = new HashSet<>();
					List<ExerciseQuestionEntity> newOrderedForGroup = new ArrayList<>();

					for (UpdateHsk30QuestionRequest qReq : partReq.questions()) {
						String normalizedCorrectKey = trimToNull(qReq.correctKey());
						if (normalizedCorrectKey != null) {
							normalizedCorrectKey = normalizedCorrectKey.toUpperCase(Locale.ROOT);
						}
						List<String> textAccepted = (isWritingPart || isSpeakingPart)
								? extractAcceptedAnswers(qReq.correctText(), qReq.acceptedAnswers())
								: List.of();
						String primaryCorrectText = textAccepted.isEmpty() ? null : textAccepted.get(0);
						BigDecimal qPoints = (qReq.points() != null && qReq.points().compareTo(BigDecimal.ZERO) > 0)
								? qReq.points().setScale(2, RoundingMode.HALF_UP)
								: fallbackPoints;

						if (qReq.questionId() == null) {
							// Tạo mới câu hỏi tùy chỉnh trong phần này
							QuestionEntity createdQ = new QuestionEntity();
							createdQ.setOwnerId(exam.getOwnerId());
							createdQ.setType((isWritingPart || isSpeakingPart) ? QuestionType.FILL : QuestionType.MCQ);
							createdQ.setHskLevel(exam.getHskLevel() != null ? exam.getHskLevel() : 1);
							createdQ.setContent(qReq.content() != null ? qReq.content().trim() : "");
							createdQ.setExplanation(qReq.explanation() != null ? qReq.explanation().trim() : null);
							boolean aiFlexible = qReq.aiFlexibleGrading() != null ? qReq.aiFlexibleGrading() : true;
							createdQ.setPayload(isSpeakingPart
									? buildSpeakingQuestionPayload(
											trimToNull(qReq.audioUrl()),
											trimToNull(qReq.imageUrl()),
											trimToNull(qReq.pinyin()),
											primaryCorrectText,
											textAccepted,
											resolvePrepSeconds(grp.getFormatCode(), qReq.prepSeconds(), null),
											resolveSpeakSeconds(grp.getFormatCode(), qReq.speakSeconds(), null)
									)
									: isWritingPart
										? buildWritingQuestionPayload(
												trimToNull(qReq.pinyin()),
												trimToNull(qReq.imageUrl()),
												primaryCorrectText,
												textAccepted,
												aiFlexible,
												resolveMinChars(grp.getFormatCode(), qReq.minChars(), null)
										)
										: buildQuestionPayload(
												trimToNull(qReq.audioUrl()),
												trimToNull(qReq.pinyin()),
												normalizedCorrectKey
										));

							if (!isWritingPart && !isSpeakingPart && qReq.options() != null && !qReq.options().isEmpty()) {
								for (int i = 0; i < qReq.options().size(); i++) {
									UpdateHsk30OptionRequest optReq = qReq.options().get(i);
									String label = (optReq.label() != null && !optReq.label().isBlank())
											? optReq.label().trim().toUpperCase(Locale.ROOT)
											: String.valueOf((char) ('A' + i));
									boolean isCorrect = normalizedCorrectKey != null && label.equalsIgnoreCase(normalizedCorrectKey);
									String optContent = optReq.content() != null ? optReq.content().trim() : "";
									String optImageUrl = trimToNull(optReq.imageUrl());
									QuestionOptionEntity createdOpt = new QuestionOptionEntity(optContent, isCorrect, i + 1, optImageUrl);
									createdOpt.setQuestion(createdQ);
									createdQ.getOptions().add(createdOpt);
								}
							}
							questionRepository.save(createdQ);

							ExerciseQuestionEntity createdEq = new ExerciseQuestionEntity(
									exam,
									grp.getSection(),
									grp,
									createdQ,
									qPoints,
									newOrderedForGroup.size() + 1
							);
							exerciseQuestionRepository.save(createdEq);
							keptEqIds.add(createdEq.getId());
							newOrderedForGroup.add(createdEq);
							continue;
						}

						ExerciseQuestionEntity eq = eqByQuestionId.get(qReq.questionId());
						if (eq == null || eq.getQuestion() == null) {
							throw new ApiException(ApiErrorCode.VALIDATION_FAILED, "Câu hỏi không thuộc đề thi hiện tại");
						}

						QuestionEntity q = eq.getQuestion();
						QuestionParsedMetadata existingMeta = (isWritingPart || isSpeakingPart) ? parseQuestionMetadata(q) : null;
						boolean aiFlexible = qReq.aiFlexibleGrading() != null
								? qReq.aiFlexibleGrading()
								: (existingMeta != null ? existingMeta.aiFlexibleGrading() : true);
						q.setType((isWritingPart || isSpeakingPart) ? QuestionType.FILL : QuestionType.MCQ);
						q.setContent(qReq.content() != null ? qReq.content().trim() : "");
						q.setExplanation(qReq.explanation() != null ? qReq.explanation().trim() : null);
						q.setPayload(isSpeakingPart
								? buildSpeakingQuestionPayload(
										trimToNull(qReq.audioUrl()),
										trimToNull(qReq.imageUrl()),
										trimToNull(qReq.pinyin()),
										primaryCorrectText,
										textAccepted,
										resolvePrepSeconds(grp.getFormatCode(), qReq.prepSeconds(), existingMeta != null ? existingMeta.prepSeconds() : null),
										resolveSpeakSeconds(grp.getFormatCode(), qReq.speakSeconds(), existingMeta != null ? existingMeta.speakSeconds() : null)
								)
								: isWritingPart
									? buildWritingQuestionPayload(
											trimToNull(qReq.pinyin()),
											trimToNull(qReq.imageUrl()),
											primaryCorrectText,
											textAccepted,
											aiFlexible,
											resolveMinChars(grp.getFormatCode(), qReq.minChars(), existingMeta != null ? existingMeta.minChars() : null)
									)
									: buildQuestionPayload(
											trimToNull(qReq.audioUrl()),
											trimToNull(qReq.pinyin()),
											normalizedCorrectKey
									));
						eq.setPoints(qPoints);

						if (!isWritingPart && !isSpeakingPart && qReq.options() != null && !qReq.options().isEmpty()) {
							List<QuestionOptionEntity> existingOptions = q.getOptions();
							for (int i = 0; i < qReq.options().size(); i++) {
								UpdateHsk30OptionRequest optReq = qReq.options().get(i);
								String label = (optReq.label() != null && !optReq.label().isBlank())
										? optReq.label().trim().toUpperCase(Locale.ROOT)
										: String.valueOf((char) ('A' + i));
								boolean isCorrect = normalizedCorrectKey != null && label.equalsIgnoreCase(normalizedCorrectKey);
								String optContent = optReq.content() != null ? optReq.content().trim() : "";
								String optImageUrl = trimToNull(optReq.imageUrl());

								QuestionOptionEntity targetOpt = null;
								if (optReq.id() != null) {
									for (QuestionOptionEntity candidate : existingOptions) {
										if (Objects.equals(candidate.getId(), optReq.id())) {
											targetOpt = candidate;
											break;
										}
									}
								}
								if (targetOpt == null && i < existingOptions.size()) {
									targetOpt = existingOptions.get(i);
								}

								if (targetOpt != null) {
									targetOpt.setContent(optContent);
									targetOpt.setImageUrl(optImageUrl);
									targetOpt.setCorrect(isCorrect);
									targetOpt.setSortOrder(i + 1);
								} else {
									QuestionOptionEntity created = new QuestionOptionEntity(optContent, isCorrect, i + 1, optImageUrl);
									created.setQuestion(q);
									existingOptions.add(created);
								}
							}
						}

						questionRepository.save(q);
						exerciseQuestionRepository.save(eq);
						keptEqIds.add(eq.getId());
						newOrderedForGroup.add(eq);
					}

					// Xóa các câu hỏi đã bị giáo viên gỡ khỏi phần này
					for (ExerciseQuestionEntity prevEq : existingByGroupId.getOrDefault(grp.getId(), Collections.emptyList())) {
						if (!keptEqIds.contains(prevEq.getId())) {
							toDeleteEqs.add(prevEq);
						}
					}
					orderedGroupQuestions.put(grp.getId(), newOrderedForGroup);
				}
			}
		}

		if (!toDeleteEqs.isEmpty()) {
			exerciseQuestionRepository.deleteAll(toDeleteEqs);
			exerciseQuestionRepository.flush();
		}

		// Đánh lại số thứ tự câu hỏi (1..N) liên tục toàn đề và gom danh sách câu hiện hữu
		List<ExerciseQuestionEntity> finalEqList = new ArrayList<>();
		int runningNumber = 1;
		for (ExerciseSectionEntity sec : sections) {
			List<QuestionGroupEntity> secGroups = questionGroupRepository.findBySection_IdOrderByPartNumberAsc(sec.getId());
			for (QuestionGroupEntity grp : secGroups) {
				List<ExerciseQuestionEntity> gEqs = orderedGroupQuestions.getOrDefault(grp.getId(), Collections.emptyList());
				for (ExerciseQuestionEntity eq : gEqs) {
					eq.setSortOrder(runningNumber++);
					exerciseQuestionRepository.save(eq);
					finalEqList.add(eq);
				}
			}
		}

		// Tính lại tổng điểm từ tất cả câu hỏi hiện có
		BigDecimal computedTotalPoints = finalEqList.stream()
				.map(eq -> eq.getPoints() != null ? eq.getPoints() : BigDecimal.valueOf(5.00))
				.reduce(BigDecimal.ZERO, BigDecimal::add)
				.setScale(2, RoundingMode.HALF_UP);
		exam.setTotalPoints(computedTotalPoints);

		ExerciseStatus targetStatus = request.status() != null ? request.status() : exam.getStatus();
		if (targetStatus == ExerciseStatus.READY) {
			validateExamReadyForPublish(sections, groupById, finalEqList);
		}
		exam.setStatus(targetStatus);
		exerciseRepository.save(exam);

		return getExamDetail(examId, false);
	}

	/**
	 * Xóa đề thi HSK 3.0 (chỉ giáo viên sở hữu hoặc ADMIN).
	 */
	@Transactional
	public void deleteExam(Long teacherId, boolean isAdmin, Long examId) {
		ExerciseEntity exam = exerciseRepository.findById(examId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.RESOURCE_NOT_FOUND, "Không tìm thấy đề thi HSK 3.0"));

		if (!isAdmin && !Objects.equals(exam.getOwnerId(), teacherId)) {
			throw new ApiException(ApiErrorCode.FORBIDDEN, "Bạn không có quyền xóa đề thi này");
		}

		List<ExerciseQuestionEntity> eqList = exerciseQuestionRepository.findByExerciseIdWithDetails(examId);
		exerciseQuestionRepository.deleteAll(eqList);
		exerciseQuestionRepository.flush();

		List<ExerciseSectionEntity> sections = exerciseSectionRepository.findByExercise_IdOrderBySortOrderAsc(examId);
		for (ExerciseSectionEntity sec : sections) {
			List<QuestionGroupEntity> groups = questionGroupRepository.findBySection_IdOrderByPartNumberAsc(sec.getId());
			questionGroupRepository.deleteAll(groups);
		}
		questionGroupRepository.flush();
		exerciseSectionRepository.deleteAll(sections);
		exerciseSectionRepository.flush();
		exerciseRepository.delete(exam);
	}

	/**
	 * Kiểm tra toàn bộ 40 câu đã đủ nội dung & đáp án đúng trước khi xuất bản READY.
	 */
	private void validateExamReadyForPublish(
			List<ExerciseSectionEntity> sections,
			Map<Long, QuestionGroupEntity> groupById,
			List<ExerciseQuestionEntity> eqList
	) {
		if (eqList.isEmpty()) {
			throw new ApiException(ApiErrorCode.VALIDATION_FAILED, "Đề thi phải có ít nhất 1 câu hỏi trước khi xuất bản");
		}

		List<String> incompleteIssues = new ArrayList<>();
		for (ExerciseQuestionEntity eq : eqList) {
			QuestionEntity q = eq.getQuestion();
			QuestionGroupEntity grp = eq.getGroup() != null ? groupById.get(eq.getGroup().getId()) : null;
			String formatCode = grp != null ? grp.getFormatCode() : "";
			int qNum = eq.getSortOrder();

			if (q == null) {
				incompleteIssues.add("Câu " + qNum + " bị thiếu dữ liệu");
				continue;
			}

			QuestionParsedMetadata meta = parseQuestionMetadata(q);

			// Câu hỏi Bài Nói (SPEAK_*): kiểm duyệt theo 3 dạng (Nhắc lại, Nhìn tranh, Trả lời mở)
			if (HskExamTemplateBlueprint.isSpeakingFormat(formatCode)) {
				boolean hasRef = (meta.correctText() != null && !meta.correctText().isBlank())
						|| (meta.acceptedAnswers() != null && !meta.acceptedAnswers().isEmpty());
				boolean hasAudio = meta.audioUrl() != null && !meta.audioUrl().isBlank();
				boolean hasImage = meta.imageUrl() != null && !meta.imageUrl().isBlank();
				boolean hasContent = q.getContent() != null && !q.getContent().isBlank();

				if (HskExamTemplateBlueprint.FORMAT_SPEAK_REPEAT.equalsIgnoreCase(formatCode)) {
					if (!hasAudio && !hasContent) {
						incompleteIssues.add("Câu " + qNum + " (Nói nhắc lại) chưa có audio hoặc câu mẫu");
					}
					if (!hasRef && !hasContent) {
						incompleteIssues.add("Câu " + qNum + " (Nói nhắc lại) chưa nhập câu chữ Hán chuẩn để chấm phát âm");
					}
				} else if (HskExamTemplateBlueprint.FORMAT_SPEAK_RETELL.equalsIgnoreCase(formatCode)) {
					if (!hasAudio && !hasContent) {
						incompleteIssues.add("Câu " + qNum + " (Nói nghe kể lại) chưa có audio đoạn nghe");
					}
					if (!hasRef && !hasContent) {
						incompleteIssues.add("Câu " + qNum + " (Nói nghe kể lại) chưa nhập nội dung đoạn nghe chuẩn cho AI chấm ý chính");
					}
				} else if (HskExamTemplateBlueprint.FORMAT_SPEAK_PICTURE_DESC.equalsIgnoreCase(formatCode)) {
					if (!hasImage) {
						incompleteIssues.add("Câu " + qNum + " (Nói nhìn tranh) chưa tải ảnh đề bài");
					}
					if (!hasRef) {
						incompleteIssues.add("Câu " + qNum + " (Nói nhìn tranh) chưa nhập mô tả tranh / câu mẫu cho AI chấm");
					}
				} else {
					if (!hasContent && !hasAudio) {
						incompleteIssues.add("Câu " + qNum + " (Nói trả lời mở) chưa nhập câu hỏi");
					}
					if (!hasRef) {
						incompleteIssues.add("Câu " + qNum + " (Nói trả lời mở) chưa nhập gợi ý đáp án cho AI chấm");
					}
				}
				continue;
			}

			// Câu hỏi Phần Viết (WRITE_*): kiểm duyệt theo từng dạng (Điền chữ, Đặt câu, Nhìn tranh đặt câu, Viết đoạn văn)
			if (HskExamTemplateBlueprint.isWritingFormat(formatCode)) {
				boolean isPictureSentence = HskExamTemplateBlueprint.isPictureWritingFormat(formatCode);
				boolean isEssay = HskExamTemplateBlueprint.isEssayWritingFormat(formatCode);
				boolean isSentenceMake = HskExamTemplateBlueprint.isSentenceWritingFormat(formatCode);
				if (isPictureSentence && (meta.imageUrl() == null || meta.imageUrl().isBlank())) {
					incompleteIssues.add("Câu " + qNum + " (Nhìn tranh đặt câu) chưa tải ảnh đề bài");
				}
				if (q.getContent() == null || q.getContent().isBlank()) {
					incompleteIssues.add("Câu " + qNum + (isEssay
							? " (Viết đoạn văn) chưa nhập chủ đề bài viết"
							: isSentenceMake
								? " (Đặt câu) chưa nhập từ cho sẵn"
								: " (Viết) chưa có nội dung đề bài"));
					continue;
				}
				boolean hasWritingAnswer = (meta.correctText() != null && !meta.correctText().isBlank())
						|| (meta.acceptedAnswers() != null && !meta.acceptedAnswers().isEmpty());
				if (!hasWritingAnswer) {
					incompleteIssues.add("Câu " + qNum + (isEssay
							? " (Viết đoạn văn) chưa nhập bài mẫu / dàn ý tham khảo cho AI chấm"
							: isSentenceMake
								? " (Đặt câu) chưa nhập câu mẫu tham khảo"
								: " (Viết) chưa nhập đáp án chữ Hán đúng"));
				}
				continue;
			}

			if (meta.correctKey() == null || meta.correctKey().isBlank()) {
				incompleteIssues.add("Câu " + qNum + " chưa chọn đáp án đúng");
				continue;
			}

			boolean isImageOnlyChoices = "LISTEN_IMAGE_3".equals(formatCode);
			boolean hasContentOrAudio = (q.getContent() != null && !q.getContent().isBlank())
					|| (meta.audioUrl() != null && !meta.audioUrl().isBlank());

			if (!isImageOnlyChoices && !hasContentOrAudio) {
				incompleteIssues.add("Câu " + qNum + " chưa có nội dung hoặc audio");
				continue;
			}

			if ("LISTEN_IMAGE_3".equals(formatCode)) {
				boolean hasAnyOptionMediaOrText = q.getOptions().stream()
						.anyMatch(o -> (o.getImageUrl() != null && !o.getImageUrl().isBlank())
								|| (o.getContent() != null && !o.getContent().isBlank()));
				if (!hasContentOrAudio && !hasAnyOptionMediaOrText) {
					incompleteIssues.add("Câu " + qNum + " chưa có audio/tranh đáp án");
				}
			} else if ("LISTEN_MCQ_3".equals(formatCode)
					|| HskExamTemplateBlueprint.FORMAT_LISTEN_MCQ_4.equals(formatCode)
					|| "LISTEN_COMPREHENSION".equals(formatCode)
					|| "READ_COMPREHENSION".equals(formatCode)
					|| HskExamTemplateBlueprint.FORMAT_READ_SENTENCE_INSERT.equals(formatCode)) {
				boolean anyBlankOpt = q.getOptions().stream()
						.anyMatch(o -> o.getContent() == null || o.getContent().isBlank());
				if (q.getOptions().size() < 2 || anyBlankOpt) {
					incompleteIssues.add("Câu " + qNum + " chưa điền đủ nội dung các đáp án lựa chọn");
				}
			}
		}

		if (!incompleteIssues.isEmpty()) {
			String preview = String.join("; ", incompleteIssues.subList(0, Math.min(4, incompleteIssues.size())));
			String suffix = incompleteIssues.size() > 4 ? " (và " + (incompleteIssues.size() - 4) + " mục khác)" : "";
			throw new ApiException(
					ApiErrorCode.VALIDATION_FAILED,
					"Chưa thể xuất bản đề thi: " + preview + suffix + ". Bạn có thể chọn Lưu nháp để hoàn thiện sau."
			);
		}
	}

	private String buildEmptySharedDataJson(HskExamTemplateBlueprint.PartBlueprint partBp) {
		try {
			if (partBp.sharedPoolSize() > 0) {
				List<Map<String, Object>> opts = new ArrayList<>();
				for (int i = 0; i < partBp.sharedPoolSize(); i++) {
					Map<String, Object> slot = new LinkedHashMap<>();
					slot.put("key", String.valueOf((char) ('A' + i)));
					if ("IMAGE".equals(partBp.sharedPoolType())) {
						slot.put("imageUrl", "");
						slot.put("description", "");
					} else {
						slot.put("text", "");
						slot.put("pinyin", "");
					}
					opts.add(slot);
				}
				return objectMapper.writeValueAsString(Map.of("options", opts));
			}
			if (partBp.hasOptionalPassage()) {
				return objectMapper.writeValueAsString(Map.of("passage", ""));
			}
			return null;
		} catch (Exception e) {
			return null;
		}
	}

	private String buildSharedDataJson(List<Hsk30SharedOptionItem> sharedOptions, String passage) {
		try {
			Map<String, Object> root = new LinkedHashMap<>();
			if (sharedOptions != null && !sharedOptions.isEmpty()) {
				List<Map<String, Object>> list = new ArrayList<>();
				for (int i = 0; i < sharedOptions.size(); i++) {
					Hsk30SharedOptionItem item = sharedOptions.get(i);
					Map<String, Object> m = new LinkedHashMap<>();
					String key = (item.key() != null && !item.key().isBlank())
							? item.key().trim().toUpperCase()
							: String.valueOf((char) ('A' + i));
					m.put("key", key);
					if (trimToNull(item.imageUrl()) != null) m.put("imageUrl", item.imageUrl().trim());
					if (trimToNull(item.text()) != null) m.put("text", item.text().trim());
					if (trimToNull(item.pinyin()) != null) m.put("pinyin", item.pinyin().trim());
					if (trimToNull(item.description()) != null) m.put("description", item.description().trim());
					list.add(m);
				}
				root.put("options", list);
			}
			if (trimToNull(passage) != null) {
				root.put("passage", passage.trim());
			}
			return root.isEmpty() ? null : objectMapper.writeValueAsString(root);
		} catch (Exception e) {
			return null;
		}
	}

	private String trimToNull(String value) {
		if (value == null) return null;
		String trimmed = value.trim();
		return trimmed.isEmpty() ? null : trimmed;
	}

	/**
	 * Lấy chi tiết đề thi HSK 3.0 kèm kiểm tra quyền truy cập của người gọi.
	 */
	@Transactional(readOnly = true)
	public Hsk30ExamDetailResponse getExamDetail(Long examId, boolean hideAnswers, Long viewerId) {
		ExerciseEntity exercise = exerciseRepository.findById(examId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.RESOURCE_NOT_FOUND));

		if (!hideAnswers) {
			if (viewerId == null || (!isUserAdmin(viewerId) && !Objects.equals(exercise.getOwnerId(), viewerId))) {
				throw new ApiException(ApiErrorCode.FORBIDDEN, "Bạn không có quyền xem đáp án hoặc biên tập đề thi này");
			}
		} else {
			assertCanAccessForTakeOrSubmit(viewerId, exercise);
		}

		return buildExamDetailResponse(exercise, hideAnswers);
	}

	/**
	 * Lấy chi tiết đề thi HSK 3.0 (dùng nội bộ sau khi đã xác thực quyền sở hữu).
	 */
	@Transactional(readOnly = true)
	public Hsk30ExamDetailResponse getExamDetail(Long examId, boolean hideAnswers) {
		ExerciseEntity exercise = exerciseRepository.findById(examId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.RESOURCE_NOT_FOUND));

		if (hideAnswers && exercise.getStatus() != ExerciseStatus.READY) {
			throw new ApiException(ApiErrorCode.FORBIDDEN, "Đề thi này đang ở trạng thái bản nháp, chưa mở cho học sinh");
		}

		return buildExamDetailResponse(exercise, hideAnswers);
	}

	private Hsk30ExamDetailResponse buildExamDetailResponse(ExerciseEntity exercise, boolean hideAnswers) {
		Long examId = exercise.getId();
		List<ExerciseQuestionEntity> eqList = exerciseQuestionRepository.findByExerciseIdWithDetails(examId);

		// Nhóm các câu hỏi theo Section -> Group
		Map<Long, List<ExerciseQuestionEntity>> sectionQuestionsMap = new LinkedHashMap<>();
		for (ExerciseQuestionEntity eq : eqList) {
			Long secId = eq.getSection() != null ? eq.getSection().getId() : 0L;
			sectionQuestionsMap.computeIfAbsent(secId, k -> new ArrayList<>()).add(eq);
		}

		List<ExerciseSectionEntity> sections = exerciseSectionRepository.findByExercise_IdOrderBySortOrderAsc(examId);
		List<Hsk30SectionItemDto> sectionDtos = new ArrayList<>();

		for (ExerciseSectionEntity sec : sections) {
			List<ExerciseQuestionEntity> secQuestions = sectionQuestionsMap.getOrDefault(sec.getId(), Collections.emptyList());

			// Nhóm theo Group
			Map<Long, List<ExerciseQuestionEntity>> groupQuestionsMap = new LinkedHashMap<>();
			for (ExerciseQuestionEntity eq : secQuestions) {
				Long grpId = eq.getGroup() != null ? eq.getGroup().getId() : 0L;
				groupQuestionsMap.computeIfAbsent(grpId, k -> new ArrayList<>()).add(eq);
			}

			List<QuestionGroupEntity> groups = questionGroupRepository.findBySection_IdOrderByPartNumberAsc(sec.getId());
			List<Hsk30PartItemDto> partDtos = new ArrayList<>();

			for (QuestionGroupEntity grp : groups) {
				boolean isWritingPart = HskExamTemplateBlueprint.isWritingFormat(grp.getFormatCode());
				boolean isSpeakingPart = HskExamTemplateBlueprint.isSpeakingFormat(grp.getFormatCode());
				boolean isSpeakAudioPrompt = HskExamTemplateBlueprint.isSpeakingAudioFormat(grp.getFormatCode());
				List<ExerciseQuestionEntity> grpQuestions = groupQuestionsMap.getOrDefault(grp.getId(), Collections.emptyList());
				List<Hsk30QuestionItemDto> questionDtos = new ArrayList<>();

				for (ExerciseQuestionEntity eq : grpQuestions) {
					QuestionEntity q = eq.getQuestion();
					if (q == null) continue;

					QuestionParsedMetadata meta = parseQuestionMetadata(q);
					List<Hsk30QuestionOptionDto> optionDtos = mapQuestionOptions(q);
					Integer effectiveMinChars = isWritingPart ? resolveMinChars(grp.getFormatCode(), meta.minChars(), null) : null;

					if (hideAnswers) {
						// Với Nói nhắc lại (SPEAK_REPEAT) & Nghe kể lại (SPEAK_RETELL) đã có audioUrl, ẩn kịch bản chữ Hán khi thí sinh làm bài
						boolean hideScript = isSpeakAudioPrompt && meta.audioUrl() != null && !meta.audioUrl().isBlank();
						String visibleContent = hideScript ? "" : q.getContent();
						questionDtos.add(Hsk30QuestionItemDto.forTake(
								q.getId(),
								eq.getSortOrder(),
								visibleContent,
								meta.audioUrl(),
								meta.imageUrl(),
								hideScript ? null : meta.pinyin(),
								isSpeakingPart ? resolvePrepSeconds(grp.getFormatCode(), meta.prepSeconds(), null) : null,
								isSpeakingPart ? resolveSpeakSeconds(grp.getFormatCode(), meta.speakSeconds(), null) : null,
								effectiveMinChars,
								eq.getPoints(),
								optionDtos
						));
					} else {
						questionDtos.add(new Hsk30QuestionItemDto(
								q.getId(),
								eq.getSortOrder(),
								q.getContent(),
								meta.audioUrl(),
								meta.imageUrl(),
								meta.pinyin(),
								isSpeakingPart ? resolvePrepSeconds(grp.getFormatCode(), meta.prepSeconds(), null) : null,
								isSpeakingPart ? resolveSpeakSeconds(grp.getFormatCode(), meta.speakSeconds(), null) : null,
								effectiveMinChars,
								eq.getPoints(),
								optionDtos,
								meta.correctKey(),
								meta.correctOptionId(),
								meta.correctText(),
								meta.acceptedAnswers(),
								isWritingPart ? meta.aiFlexibleGrading() : null,
								q.getExplanation()
						));
					}
				}

				GroupParsedData parsedGroup = parseGroupData(grp.getSharedData());
				partDtos.add(new Hsk30PartItemDto(
						grp.getId(),
						grp.getPartNumber(),
						grp.getTitle(),
						grp.getInstruction(),
						grp.getFormatCode(),
						grp.getSharedData(),
						parsedGroup.options(),
						parsedGroup.passage(),
						questionDtos
				));
			}

			sectionDtos.add(new Hsk30SectionItemDto(
					sec.getId(),
					sec.getName(),
					sec.getSortOrder(),
					partDtos
			));
		}

		return new Hsk30ExamDetailResponse(
				exercise.getId(),
				exercise.getTitle(),
				exercise.getDescription(),
				exercise.getHskLevel(),
				exercise.getHskStandard(),
				exercise.getDifficultyLevel(),
				exercise.getStatus(),
				exercise.getOwnerId(),
				exercise.getTimeLimitMinutes(),
				exercise.getTotalPoints(),
				exercise.getPassingScore(),
				eqList.size(),
				sectionDtos,
				exercise.getCreatedAt()
		);
	}

	/**
	 * Phiên âm & chấm âm học tức thì cho 1 câu Bài Nói HSK 3.0 (không lưu file audio lên server, chạy hoàn toàn ngoài DB transaction).
	 */
	public Hsk30SpeakingTranscribeResponse transcribeSpeakingAnswer(
			Long studentId,
			Long examId,
			Long questionId,
			MultipartFile audio,
			Double durationSeconds,
			String clientRecognizedText
	) {
		if (questionId == null) {
			throw new ApiException(ApiErrorCode.VALIDATION_FAILED, "Thiếu mã câu hỏi Nói");
		}
		byte[] audioBytes = validateAndReadSpeakingAudio(audio, durationSeconds);

		// Phase 1: short read-only DB check for authorization & question metadata
		SpeakingQuestionContext ctx = readTx.execute(status -> {
			ExerciseEntity exercise = exerciseRepository.findById(examId)
					.orElseThrow(() -> new ApiException(ApiErrorCode.RESOURCE_NOT_FOUND, "Không tìm thấy đề thi HSK 3.0"));
			assertCanAccessForTakeOrSubmit(studentId, exercise);
			List<ExerciseQuestionEntity> eqList = exerciseQuestionRepository.findByExerciseIdWithDetails(examId);
			ExerciseQuestionEntity targetEq = eqList.stream()
					.filter(eq -> eq.getQuestion() != null && Objects.equals(eq.getQuestion().getId(), questionId))
					.findFirst()
					.orElseThrow(() -> new ApiException(ApiErrorCode.RESOURCE_NOT_FOUND, "Câu hỏi không thuộc đề thi hiện tại"));
			String formatCode = targetEq.getGroup() != null ? targetEq.getGroup().getFormatCode() : "";
			if (!HskExamTemplateBlueprint.isSpeakingFormat(formatCode)) {
				throw new ApiException(ApiErrorCode.VALIDATION_FAILED, "Câu hỏi này không thuộc Phần Nói");
			}
			QuestionParsedMetadata meta = parseQuestionMetadata(targetEq.getQuestion());
			String referenceText = trimToNull(meta.correctText()) != null
					? trimToNull(meta.correctText())
					: trimToNull(targetEq.getQuestion().getContent());
			return new SpeakingQuestionContext(formatCode, referenceText);
		});

		if (ctx == null) {
			Arrays.fill(audioBytes, (byte) 0);
			throw new ApiException(ApiErrorCode.INTERNAL_ERROR, "Không thể tải ngữ cảnh câu hỏi Nói");
		}

		// Phase 2: External speech recognition / acoustics OUTSIDE DB transaction (0 lưu file lên server)
		try {
			String contentType = audio.getContentType() != null ? audio.getContentType() : "audio/webm";
			PronunciationAssessmentResult result;
			if (HskExamTemplateBlueprint.FORMAT_SPEAK_REPEAT.equalsIgnoreCase(ctx.formatCode())) {
				String ref = ctx.referenceText() != null ? ctx.referenceText() : "你好";
				result = pronunciationProvider.assess(ref, audioBytes, contentType, clientRecognizedText);
			} else {
				result = pronunciationProvider.transcribeOpenSpeech(audioBytes, contentType, clientRecognizedText);
			}

			String transcript = result.recognizedText() != null ? result.recognizedText().trim() : "";
			double overall = round1(result.overallScore());
			double accuracy = round1(result.accuracyScore());
			double fluency = round1(result.fluencyScore());
			double completeness = round1(result.completenessScore());
			String token = signSpeakingToken(studentId, examId, questionId, transcript, overall, accuracy, fluency, completeness);

			return new Hsk30SpeakingTranscribeResponse(
					questionId,
					transcript,
					overall,
					accuracy,
					fluency,
					completeness,
					result.feedbackCode(),
					result.feedbackMessage(),
					token
			);
		} finally {
			Arrays.fill(audioBytes, (byte) 0);
		}
	}

	private byte[] validateAndReadSpeakingAudio(MultipartFile audio, Double durationSeconds) {
		if (audio == null || audio.isEmpty()) {
			throw new ApiException(ApiErrorCode.INVALID_AUDIO, "Tệp ghi âm không được để trống");
		}
		if (audio.getSize() > MAX_SPEAKING_AUDIO_BYTES) {
			throw new ApiException(ApiErrorCode.INVALID_AUDIO, "Kích thước tệp ghi âm vượt quá 10 MB");
		}
		String contentType = audio.getContentType() != null ? audio.getContentType().toLowerCase(Locale.ROOT) : "";
		String filename = audio.getOriginalFilename() != null ? audio.getOriginalFilename().toLowerCase(Locale.ROOT) : "";
		boolean allowedMime = ALLOWED_SPEAKING_MIMES.stream().anyMatch(contentType::startsWith);
		boolean allowedExt = ALLOWED_SPEAKING_EXTS.stream().anyMatch(filename::endsWith);
		if (!allowedMime && !allowedExt) {
			throw new ApiException(ApiErrorCode.INVALID_AUDIO, "Định dạng tệp ghi âm không được hỗ trợ");
		}
		if (durationSeconds != null && (durationSeconds < MIN_SPEAKING_SECONDS || durationSeconds > MAX_SPEAKING_SECONDS)) {
			throw new ApiException(ApiErrorCode.INVALID_AUDIO, "Thời lượng bản ghi âm phải từ 0.5 đến 135 giây");
		}
		try {
			byte[] bytes = audio.getBytes();
			if (bytes.length == 0) {
				throw new ApiException(ApiErrorCode.INVALID_AUDIO, "Dữ liệu âm thanh trống");
			}
			return bytes;
		} catch (IOException ex) {
			throw new ApiException(ApiErrorCode.INVALID_AUDIO, "Không thể đọc dữ liệu ghi âm");
		}
	}

	private double round1(double val) {
		if (Double.isNaN(val) || Double.isInfinite(val)) return 0.0;
		return Math.round(Math.min(100.0, Math.max(0.0, val)) * 10.0) / 10.0;
	}

	private String signSpeakingToken(
			Long studentId,
			Long examId,
			Long questionId,
			String transcript,
			double overall,
			double accuracy,
			double fluency,
			double completeness
	) {
		try {
			String canonical = String.format(
					Locale.ROOT,
					"%d|%d|%d|%s|%.1f|%.1f|%.1f|%.1f",
					studentId, examId, questionId, transcript != null ? transcript : "",
					overall, accuracy, fluency, completeness
			);
			Mac mac = Mac.getInstance("HmacSHA256");
			mac.init(new SecretKeySpec(speakingTokenSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
			byte[] digest = mac.doFinal(canonical.getBytes(StandardCharsets.UTF_8));
			return Base64.getUrlEncoder().withoutPadding().encodeToString(digest);
		} catch (Exception ex) {
			throw new ApiException(ApiErrorCode.INTERNAL_ERROR, "Không thể ký xác thực kết quả bài nói");
		}
	}

	private boolean verifySpeakingToken(Long studentId, Long examId, Long questionId, Hsk30StudentAnswerDto ans) {
		if (ans == null || ans.speakingVerificationToken() == null || ans.speakingVerificationToken().isBlank()) {
			return false;
		}
		if (ans.speakingPronunciationScore() == null) {
			return false;
		}
		String transcript = ans.speakingTranscript() != null ? ans.speakingTranscript().trim() : "";
		double overall = round1(ans.speakingPronunciationScore());
		double accuracy = round1(ans.speakingAccuracyScore() != null ? ans.speakingAccuracyScore() : overall);
		double fluency = round1(ans.speakingFluencyScore() != null ? ans.speakingFluencyScore() : overall);
		double completeness = round1(ans.speakingCompletenessScore() != null ? ans.speakingCompletenessScore() : overall);
		String expected = signSpeakingToken(studentId, examId, questionId, transcript, overall, accuracy, fluency, completeness);
		return MessageDigest.isEqual(
				expected.getBytes(StandardCharsets.UTF_8),
				ans.speakingVerificationToken().trim().getBytes(StandardCharsets.UTF_8)
		);
	}

	/**
	 * Chấm điểm bài thi HSK 3.0 theo kiến trúc Hybrid 2 tầng (chạy AI Viết & AI Nói song song hoàn toàn ngoài DB transaction):
	 * - Phase 1 (readTx): Tải snapshot đề, kiểm tra quyền & đợt giao bài, xác thực chữ ký HMAC bài Nói, gom ứng viên AI.
	 * - Phase 2 (no tx): Chạy song song batch AI Viết & batch AI Nói Rubric (fallback an toàn nếu lỗi mạng).
	 * - Phase 3 (writeTx): Tổng hợp điểm 4 kỹ năng (tách Thi viết /300 & Bài Nói /100), lưu bài nộp lớp học, cộng XP & streak.
	 */
	public Hsk30ExamResultResponse submitExam(Long studentId, Long examId, Hsk30SubmitExamRequest request) {
		Map<Long, Hsk30StudentAnswerDto> studentAnswers = new HashMap<>();
		if (request.answers() != null) {
			for (Hsk30StudentAnswerDto ans : request.answers()) {
				if (ans.questionId() != null) {
					studentAnswers.put(ans.questionId(), ans);
				}
			}
		}

		// Phase 1: Short read-only transaction — tải đề, kiểm tra quyền, xác thực HMAC bài Nói, gom ứng viên AI
		ExamSubmitSnapshot snapshot = readTx.execute(status -> loadSubmitSnapshot(studentId, examId, request.assignmentId(), studentAnswers));
		if (snapshot == null) {
			throw new ApiException(ApiErrorCode.INTERNAL_ERROR, "Không thể tải dữ liệu chấm bài thi");
		}

		// Phase 2: External AI batch calls OUTSIDE DB transaction (chạy song song Viết & Nói để giữ độ trễ thấp)
		CompletableFuture<Map<Long, HskWritingAiGrader.WritingAiVerdict>> writingFuture = snapshot.aiCandidates().isEmpty()
				? CompletableFuture.completedFuture(Collections.emptyMap())
				: CompletableFuture.supplyAsync(() -> writingAiGrader.gradeBatch(snapshot.aiCandidates()));
		CompletableFuture<Map<Long, HskSpeakingAiGrader.SpeakingAiVerdict>> speakingFuture = snapshot.speakingAiCandidates().isEmpty()
				? CompletableFuture.completedFuture(Collections.emptyMap())
				: CompletableFuture.supplyAsync(() -> speakingAiGrader.gradeBatch(snapshot.speakingAiCandidates()));

		Map<Long, HskWritingAiGrader.WritingAiVerdict> writingVerdicts = writingFuture.join();
		Map<Long, HskSpeakingAiGrader.SpeakingAiVerdict> speakingVerdicts = speakingFuture.join();

		// Phase 3: Short write transaction — tổng hợp kết quả, lưu bài nộp lớp học, thưởng XP & streak
		return writeTx.execute(status -> finalizeAndPersistSubmit(
				studentId, examId, request, snapshot, studentAnswers, writingVerdicts, speakingVerdicts
		));
	}

	private ExamSubmitSnapshot loadSubmitSnapshot(
			Long studentId,
			Long examId,
			Long assignmentId,
			Map<Long, Hsk30StudentAnswerDto> studentAnswers
	) {
		ExerciseEntity exercise = exerciseRepository.findById(examId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.RESOURCE_NOT_FOUND));

		userRepository.findById(studentId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.RESOURCE_NOT_FOUND));

		assertCanAccessForTakeOrSubmit(studentId, exercise);

		if (assignmentId != null) {
			validateAssignmentEligibilityForSubmit(studentId, examId, assignmentId);
		}

		List<ExerciseQuestionEntity> eqList = exerciseQuestionRepository.findByExerciseIdWithDetails(examId);
		Map<Long, List<ExerciseQuestionEntity>> secMap = new LinkedHashMap<>();
		for (ExerciseQuestionEntity eq : eqList) {
			Long secId = eq.getSection() != null ? eq.getSection().getId() : 0L;
			secMap.computeIfAbsent(secId, k -> new ArrayList<>()).add(eq);
		}

		int examLevel = exercise.getHskLevel() != null ? exercise.getHskLevel() : 1;
		List<ExerciseSectionEntity> sections = exerciseSectionRepository.findByExercise_IdOrderBySortOrderAsc(examId);
		List<SubmitSectionSnapshot> sectionSnapshots = new ArrayList<>();
		List<HskWritingAiGrader.WritingGradingCandidate> aiCandidates = new ArrayList<>();
		List<HskSpeakingAiGrader.SpeakingGradingCandidate> speakingAiCandidates = new ArrayList<>();
		Map<Long, VerifiedSpeakingSubmission> verifiedSpeakingMap = new LinkedHashMap<>();

		for (ExerciseSectionEntity sec : sections) {
			List<ExerciseQuestionEntity> secQuestions = secMap.getOrDefault(sec.getId(), Collections.emptyList());
			Map<Long, List<ExerciseQuestionEntity>> grpMap = new LinkedHashMap<>();
			for (ExerciseQuestionEntity eq : secQuestions) {
				Long grpId = eq.getGroup() != null ? eq.getGroup().getId() : 0L;
				grpMap.computeIfAbsent(grpId, k -> new ArrayList<>()).add(eq);
			}

			List<QuestionGroupEntity> groups = questionGroupRepository.findBySection_IdOrderByPartNumberAsc(sec.getId());
			String skillType = resolveSkillType(sec, groups);
			List<SubmitPartSnapshot> partSnapshots = new ArrayList<>();

			for (QuestionGroupEntity grp : groups) {
				boolean isWritingPart = HskExamTemplateBlueprint.isWritingFormat(grp.getFormatCode());
				boolean isSpeakingPart = HskExamTemplateBlueprint.isSpeakingFormat(grp.getFormatCode());
				List<ExerciseQuestionEntity> grpQuestions = grpMap.getOrDefault(grp.getId(), Collections.emptyList());
				List<SubmitQuestionSnapshot> qSnapshots = new ArrayList<>();

				for (ExerciseQuestionEntity eq : grpQuestions) {
					QuestionEntity q = eq.getQuestion();
					if (q == null) continue;

					QuestionParsedMetadata meta = parseQuestionMetadata(q);
					BigDecimal points = eq.getPoints() != null ? eq.getPoints() : BigDecimal.valueOf(5.00);
					qSnapshots.add(new SubmitQuestionSnapshot(
							q.getId(),
							eq.getSortOrder(),
							q.getContent(),
							q.getExplanation(),
							points,
							meta
					));

					if (isWritingPart && meta.aiFlexibleGrading()) {
						Hsk30StudentAnswerDto ans = studentAnswers.get(q.getId());
						String studentText = ans != null ? trimToNull(ans.textAnswer()) : null;
						if (studentText != null && !matchesWritingAnswer(studentText, meta.correctText(), meta.acceptedAnswers())) {
							aiCandidates.add(new HskWritingAiGrader.WritingGradingCandidate(
									q.getId(),
									eq.getSortOrder(),
									examLevel,
									grp.getFormatCode(),
									q.getContent(),
									meta.pinyin(),
									meta.acceptedAnswers(),
									studentText,
									resolveMinChars(grp.getFormatCode(), meta.minChars(), null)
							));
						}
					} else if (isSpeakingPart) {
						Hsk30StudentAnswerDto ans = studentAnswers.get(q.getId());
						if (ans != null && verifySpeakingToken(studentId, examId, q.getId(), ans)) {
							String transcript = ans.speakingTranscript() != null ? ans.speakingTranscript().trim() : "";
							double overall = round1(ans.speakingPronunciationScore());
							double accuracy = round1(ans.speakingAccuracyScore() != null ? ans.speakingAccuracyScore() : overall);
							double fluency = round1(ans.speakingFluencyScore() != null ? ans.speakingFluencyScore() : overall);
							double completeness = round1(ans.speakingCompletenessScore() != null ? ans.speakingCompletenessScore() : overall);
							verifiedSpeakingMap.put(q.getId(), new VerifiedSpeakingSubmission(
									transcript, overall, accuracy, fluency, completeness, trimToNull(ans.speakingFeedback())
							));
							if (HskExamTemplateBlueprint.isOpenSpeakingFormat(grp.getFormatCode())
									&& !transcript.isEmpty()
									&& overall > 0.0) {
								speakingAiCandidates.add(new HskSpeakingAiGrader.SpeakingGradingCandidate(
										q.getId(),
										eq.getSortOrder(),
										examLevel,
										grp.getFormatCode(),
										q.getContent(),
										meta.acceptedAnswers(),
										transcript,
										overall
								));
							}
						}
					}
				}

				GroupParsedData parsedGroup = parseGroupData(grp.getSharedData());
				partSnapshots.add(new SubmitPartSnapshot(
						grp.getId(),
						grp.getPartNumber(),
						grp.getTitle(),
						grp.getInstruction(),
						grp.getFormatCode(),
						grp.getSharedData(),
						parsedGroup.options(),
						parsedGroup.passage(),
						isWritingPart,
						isSpeakingPart,
						qSnapshots
				));
			}

			sectionSnapshots.add(new SubmitSectionSnapshot(
					sec.getId(),
					sec.getName(),
					skillType,
					sec.getSortOrder(),
					partSnapshots
			));
		}

		return new ExamSubmitSnapshot(
				exercise.getId(),
				exercise.getTitle(),
				exercise.getHskLevel(),
				exercise.getHskStandard(),
				exercise.getDifficultyLevel(),
				exercise.getTotalPoints(),
				exercise.getPassingScore(),
				eqList.size(),
				sectionSnapshots,
				aiCandidates,
				speakingAiCandidates,
				verifiedSpeakingMap
		);
	}

	private int validateAssignmentEligibilityForSubmit(Long studentId, Long examId, Long assignmentId) {
		AssignmentEntity targetAssignment = assignmentRepository.findById(assignmentId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.ASSIGNMENT_NOT_FOUND));
		if (!Objects.equals(targetAssignment.getExercise().getId(), examId)) {
			throw new ApiException(ApiErrorCode.VALIDATION_FAILED, "Đợt giao bài không khớp với đề thi hiện tại");
		}
		if (targetAssignment.getStatus() == AssignmentStatus.CANCELLED
				|| targetAssignment.getStatus() == AssignmentStatus.ARCHIVED) {
			throw new ApiException(ApiErrorCode.FORBIDDEN, "Đợt giao bài này đã bị hủy hoặc đóng");
		}
		ClassMemberEntity member = classMemberRepository
				.findByClassroom_IdAndStudent_Id(targetAssignment.getClassroom().getId(), studentId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.FORBIDDEN, "Bạn không thuộc lớp học của đợt giao bài này"));
		if (member.getStatus() != ClassMemberStatus.ACTIVE) {
			throw new ApiException(ApiErrorCode.FORBIDDEN, "Bạn không còn là thành viên hoạt động của lớp học này");
		}
		Instant now = Instant.now();
		if (targetAssignment.getStartTime().isAfter(now)) {
			throw new ApiException(ApiErrorCode.ASSIGNMENT_NOT_YET_STARTED);
		}
		Optional<AssignmentStudentOverrideEntity> overrideOpt = assignmentStudentOverrideRepository
				.findByAssignment_IdAndStudent_Id(targetAssignment.getId(), studentId);
		Instant effectiveDueTime = overrideOpt
				.map(AssignmentStudentOverrideEntity::getExtendedDueTime)
				.filter(Objects::nonNull)
				.orElse(targetAssignment.getDueTime());
		int allowedAttempts = overrideOpt
				.map(AssignmentStudentOverrideEntity::getAllowedAttempts)
				.filter(Objects::nonNull)
				.orElse(1);

		List<AssignmentSubmissionEntity> existingSubs = assignmentSubmissionRepository
				.findByAssignment_IdAndStudent_IdOrderByAttemptNumberDesc(targetAssignment.getId(), studentId);
		long completedCount = existingSubs.stream().filter(s -> s.getStatus().isCompleted()).count();
		if (completedCount >= allowedAttempts) {
			throw new ApiException(ApiErrorCode.ASSIGNMENT_ALREADY_SUBMITTED);
		}
		if (now.isAfter(effectiveDueTime)) {
			throw new ApiException(ApiErrorCode.ASSIGNMENT_ALREADY_EXPIRED);
		}
		return existingSubs.isEmpty() ? 1 : (existingSubs.get(0).getAttemptNumber() + 1);
	}

	private Hsk30ExamResultResponse finalizeAndPersistSubmit(
			Long studentId,
			Long examId,
			Hsk30SubmitExamRequest request,
			ExamSubmitSnapshot snapshot,
			Map<Long, Hsk30StudentAnswerDto> studentAnswers,
			Map<Long, HskWritingAiGrader.WritingAiVerdict> aiVerdicts,
			Map<Long, HskSpeakingAiGrader.SpeakingAiVerdict> speakingVerdicts
	) {
		UserEntity student = userRepository.findById(studentId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.RESOURCE_NOT_FOUND));

		AssignmentEntity targetAssignment = null;
		int nextAttemptNumber = 1;
		if (request.assignmentId() != null) {
			// Tái kiểm tra giới hạn lượt nộp ngay trong writeTx để tránh race condition khi học sinh double-click
			nextAttemptNumber = validateAssignmentEligibilityForSubmit(studentId, examId, request.assignmentId());
			targetAssignment = assignmentRepository.findById(request.assignmentId())
					.orElseThrow(() -> new ApiException(ApiErrorCode.ASSIGNMENT_NOT_FOUND));
		}

		List<Hsk30GradedSectionDto> gradedSections = new ArrayList<>();
		int totalCorrectCount = 0;
		int totalQuestionCount = snapshot.totalQuestionCount();
		BigDecimal totalEarnedScore = BigDecimal.ZERO;
		BigDecimal listeningScore = BigDecimal.ZERO;
		BigDecimal readingScore = BigDecimal.ZERO;
		BigDecimal writingScore = BigDecimal.ZERO;
		BigDecimal speakingScore = BigDecimal.ZERO;
		BigDecimal speakingMaxScore = BigDecimal.ZERO;
		BigDecimal writtenMaxScore = BigDecimal.ZERO;
		boolean hasWritingSection = false;
		boolean hasSpeakingSection = false;
		List<StudentAnswerItemDto> scoredSubmissionAnswers = new ArrayList<>();

		for (SubmitSectionSnapshot sec : snapshot.sections()) {
			List<Hsk30GradedPartDto> gradedParts = new ArrayList<>();
			int secCorrectCount = 0;
			int secTotalCount = 0;
			BigDecimal secScore = BigDecimal.ZERO;
			BigDecimal secMaxScore = BigDecimal.ZERO;

			for (SubmitPartSnapshot part : sec.parts()) {
				boolean isWritingPart = part.isWritingPart();
				boolean isSpeakingPart = part.isSpeakingPart();
				List<Hsk30GradedQuestionDto> gradedQuestions = new ArrayList<>();
				int grpCorrectCount = 0;
				int grpTotalCount = part.questions().size();
				BigDecimal grpScore = BigDecimal.ZERO;

				for (SubmitQuestionSnapshot q : part.questions()) {
					secTotalCount++;
					secMaxScore = secMaxScore.add(q.points());

					QuestionParsedMetadata meta = q.meta();
					Hsk30StudentAnswerDto ans = studentAnswers.get(q.questionId());
					String selectedKey = ans != null ? ans.selectedKey() : null;
					Long selectedOptionId = ans != null ? ans.selectedOptionId() : null;
					String studentTextAnswer = ans != null ? trimToNull(ans.textAnswer()) : null;

					boolean isCorrect = false;
					BigDecimal earned = BigDecimal.ZERO;
					String gradedBy = null;
					String aiFeedback = null;
					Double pronScore = null;
					Double accScore = null;
					Double fluScore = null;
					Double compScore = null;

					if (isSpeakingPart) {
						VerifiedSpeakingSubmission verified = snapshot.verifiedSpeakingByQId().get(q.questionId());
						if (verified != null) {
							studentTextAnswer = verified.transcript();
							pronScore = verified.overallScore();
							accScore = verified.accuracyScore();
							fluScore = verified.fluencyScore();
							compScore = verified.completenessScore();
							gradedBy = "AI_SPEAKING";

							double combinedPct;
							if (HskExamTemplateBlueprint.FORMAT_SPEAK_REPEAT.equalsIgnoreCase(part.formatCode())) {
								combinedPct = verified.overallScore();
								aiFeedback = verified.feedback();
							} else {
								HskSpeakingAiGrader.SpeakingAiVerdict spVerdict = speakingVerdicts.get(q.questionId());
								double contentPct = spVerdict != null ? spVerdict.contentScore() : 0.0;
								boolean isPictureSpeak = HskExamTemplateBlueprint.FORMAT_SPEAK_PICTURE_DESC.equalsIgnoreCase(part.formatCode());
								combinedPct = isPictureSpeak
										? (0.40 * verified.overallScore() + 0.60 * contentPct)
										: (0.35 * verified.overallScore() + 0.65 * contentPct);
								if (spVerdict != null && spVerdict.feedback() != null && !spVerdict.feedback().isBlank()) {
									aiFeedback = spVerdict.feedback();
								} else {
									aiFeedback = verified.feedback();
								}
							}

							combinedPct = Math.max(0.0, Math.min(100.0, combinedPct));
							isCorrect = combinedPct >= 60.0;
							earned = combinedPct <= 0.0
									? BigDecimal.ZERO
									: q.points().multiply(BigDecimal.valueOf(combinedPct / 100.0)).setScale(2, RoundingMode.HALF_UP);
						} else if (ans != null && (ans.speakingTranscript() != null || ans.speakingPronunciationScore() != null)) {
							// Chữ ký HMAC không hợp lệ (nghi vấn sửa điểm client) -> không tính điểm
							gradedBy = "UNVERIFIED_SPEAKING";
							aiFeedback = "Bản ghi âm chưa qua xác thực máy chủ, vui lòng thu âm lại trực tiếp trong phòng thi.";
						}
					} else if (isWritingPart) {
						if (matchesWritingAnswer(studentTextAnswer, meta.correctText(), meta.acceptedAnswers())) {
							isCorrect = true;
							earned = q.points();
							gradedBy = "EXACT";
						} else if (studentTextAnswer != null && aiVerdicts.containsKey(q.questionId())) {
							HskWritingAiGrader.WritingAiVerdict verdict = aiVerdicts.get(q.questionId());
							double ratio = verdict.scoreRatio();
							isCorrect = verdict.accepted() || ratio >= 0.6;
							if (ratio <= 0.0) {
								earned = BigDecimal.ZERO;
							} else if (ratio >= 1.0) {
								earned = q.points();
							} else {
								earned = q.points().multiply(BigDecimal.valueOf(ratio)).setScale(2, RoundingMode.HALF_UP);
							}
							gradedBy = "AI_CONTEXT";
							aiFeedback = verdict.feedback();
						} else if (studentTextAnswer != null) {
							gradedBy = "EXACT";
						}
					} else if (meta.correctKey() != null && selectedKey != null) {
						isCorrect = meta.correctKey().trim().equalsIgnoreCase(selectedKey.trim());
						earned = isCorrect ? q.points() : BigDecimal.ZERO;
					} else if (meta.correctOptionId() != null && selectedOptionId != null) {
						isCorrect = meta.correctOptionId().equals(selectedOptionId);
						earned = isCorrect ? q.points() : BigDecimal.ZERO;
					}

					if (isCorrect) {
						grpCorrectCount++;
						secCorrectCount++;
						totalCorrectCount++;
					}

					grpScore = grpScore.add(earned);
					secScore = secScore.add(earned);
					totalEarnedScore = totalEarnedScore.add(earned);

					boolean isOpenTextDisplay = isWritingPart || isSpeakingPart;
					gradedQuestions.add(new Hsk30GradedQuestionDto(
							q.questionId(),
							q.questionNumber(),
							q.content(),
							meta.audioUrl(),
							meta.imageUrl(),
							meta.pinyin(),
							isOpenTextDisplay ? null : selectedKey,
							isOpenTextDisplay ? null : meta.correctKey(),
							isOpenTextDisplay ? null : selectedOptionId,
							isOpenTextDisplay ? null : meta.correctOptionId(),
							isOpenTextDisplay ? studentTextAnswer : null,
							isOpenTextDisplay ? meta.correctText() : null,
							isOpenTextDisplay ? meta.acceptedAnswers() : null,
							gradedBy,
							aiFeedback,
							pronScore,
							accScore,
							fluScore,
							compScore,
							isCorrect,
							earned,
							q.points(),
							q.explanation()
					));

					scoredSubmissionAnswers.add(new StudentAnswerItemDto(
							q.questionId(),
							isOpenTextDisplay ? null : selectedOptionId,
							isOpenTextDisplay ? studentTextAnswer : selectedKey,
							isCorrect,
							earned.setScale(2, RoundingMode.HALF_UP)
					));
				}

				gradedParts.add(new Hsk30GradedPartDto(
						part.groupId(),
						part.partNumber(),
						part.title(),
						part.instruction(),
						part.formatCode(),
						part.sharedData(),
						part.sharedOptions(),
						part.passage(),
						gradedQuestions,
						grpCorrectCount,
						grpTotalCount,
						grpScore
				));
			}

			String skillType = sec.skillType();
			if ("SPEAKING".equalsIgnoreCase(skillType)) {
				hasSpeakingSection = true;
				speakingScore = speakingScore.add(secScore);
				speakingMaxScore = speakingMaxScore.add(secMaxScore);
			} else if ("LISTENING".equalsIgnoreCase(skillType)) {
				listeningScore = listeningScore.add(secScore);
				writtenMaxScore = writtenMaxScore.add(secMaxScore);
			} else if ("WRITING".equalsIgnoreCase(skillType)) {
				hasWritingSection = true;
				writingScore = writingScore.add(secScore);
				writtenMaxScore = writtenMaxScore.add(secMaxScore);
			} else {
				readingScore = readingScore.add(secScore);
				writtenMaxScore = writtenMaxScore.add(secMaxScore);
			}

			gradedSections.add(new Hsk30GradedSectionDto(
					sec.sectionId(),
					sec.name(),
					skillType,
					sec.sortOrder(),
					gradedParts,
					secCorrectCount,
					secTotalCount,
					secScore,
					secMaxScore
			));
		}

		BigDecimal defaultPassing = (snapshot.hskLevel() != null && snapshot.hskLevel() >= 2)
				? BigDecimal.valueOf(180.0)
				: BigDecimal.valueOf(120.0);
		BigDecimal passingScore = snapshot.passingScore() != null ? snapshot.passingScore() : defaultPassing;
		BigDecimal writtenTotalScore = listeningScore.add(readingScore).add(writingScore);
		boolean writtenPassed = writtenTotalScore.compareTo(passingScore) >= 0;
		Boolean speakingPassed = hasSpeakingSection
				? speakingScore.compareTo(DEFAULT_SPEAKING_PASSING_SCORE) >= 0
				: null;
		boolean passed = hasSpeakingSection
				? (writtenPassed && Boolean.TRUE.equals(speakingPassed))
				: writtenPassed;

		// Cộng điểm XP và chuỗi streak học tập
		int xpAwarded = totalCorrectCount * 5;
		if (passed) {
			xpAwarded += 50; // Thưởng thêm 50 XP khi thi đỗ HSK 3.0
		}
		if (xpAwarded > 0) {
			try {
				xpLevelService.awardXp(
						student,
						xpAwarded,
						"HSK_EXAM_PASS",
						"exercise:" + examId,
						"Hoàn thành thi thử HSK 3.0: " + snapshot.title() + " (" + totalCorrectCount + "/" + totalQuestionCount + " câu đúng)"
				);
			} catch (Exception e) {
				log.warn("Could not award XP for HSK 3.0 exam: {}", e.getMessage());
			}
		}

		try {
			streakService.recordDailyGoalCompletion(student, LocalDate.now());
		} catch (Exception e) {
			log.warn("Could not update streak: {}", e.getMessage());
		}

		Long savedSubmissionId = null;
		if (targetAssignment != null) {
			AssignmentSubmissionEntity submission = AssignmentSubmissionEntity.createAttempt(
					targetAssignment,
					student,
					nextAttemptNumber
			);
			if (request.timeSpentSeconds() != null && request.timeSpentSeconds() > 0) {
				submission.setStartedAt(Instant.now().minusSeconds(request.timeSpentSeconds()));
			}
			String serializedAnswers = "[]";
			try {
				serializedAnswers = objectMapper.writeValueAsString(scoredSubmissionAnswers);
			} catch (Exception ignored) {
			}
			submission.submit(totalEarnedScore.setScale(2, RoundingMode.HALF_UP), serializedAnswers);
			AssignmentSubmissionEntity savedSub = assignmentSubmissionRepository.save(submission);
			savedSubmissionId = savedSub.getId();
		}

		return new Hsk30ExamResultResponse(
				snapshot.examId(),
				snapshot.title(),
				snapshot.hskLevel(),
				snapshot.hskStandard(),
				snapshot.difficultyLevel(),
				totalEarnedScore,
				snapshot.totalPoints() != null
						? snapshot.totalPoints()
						: ((snapshot.hskLevel() != null && snapshot.hskLevel() >= 2) ? BigDecimal.valueOf(300.0) : BigDecimal.valueOf(200.0)),
				passingScore,
				passed,
				listeningScore,
				readingScore,
				hasWritingSection ? writingScore : null,
				hasSpeakingSection ? speakingScore : null,
				hasSpeakingSection ? speakingMaxScore : null,
				hasSpeakingSection ? DEFAULT_SPEAKING_PASSING_SCORE : null,
				speakingPassed,
				writtenTotalScore,
				writtenMaxScore,
				writtenPassed,
				totalCorrectCount,
				totalQuestionCount,
				request.timeSpentSeconds(),
				gradedSections,
				Instant.now(),
				savedSubmissionId
		);
	}

	/**
	 * Tự động tạo đề thi mẫu HSK 1 theo chuẩn HSK 3.0 đầy đủ 40 câu hỏi qua 8 part với nội dung chuẩn hóa.
	 */
	@Transactional
	public Hsk30ExamDetailResponse seedSampleHsk1Exam(Long teacherId) {
		String defaultTitle = "Đề thi thử HSK 1 - Chuẩn HSK 3.0 (Đề Mẫu Số 01)";
		Optional<ExerciseEntity> existing = exerciseRepository.findAll().stream()
				.filter(e -> "HSK_3_0".equalsIgnoreCase(e.getHskStandard()) && defaultTitle.equals(e.getTitle()))
				.findFirst();

		if (existing.isPresent()) {
			return getExamDetail(existing.get().getId(), false);
		}

		ExerciseEntity exam = new ExerciseEntity();
		exam.setOwnerId(teacherId);
		exam.setTitle(defaultTitle);
		exam.setDescription("Đề thi thử chuẩn HSK 3.0 Cấp 1 gồm 40 câu hỏi trắc nghiệm chia thành 2 phần: Nghe (20 câu, 100 điểm) và Đọc (20 câu, 100 điểm). Thời gian làm bài 40 phút. Điểm đạt: từ 120/200 điểm.");
		exam.setExerciseType(ExerciseType.MOCK_EXAM);
		exam.setStatus(ExerciseStatus.READY);
		exam.setHskLevel(1);
		exam.setHskStandard("HSK_3_0");
		exam.setTimeLimitMinutes(40);
		exam.setTotalPoints(BigDecimal.valueOf(200.00));
		exam.setPassingScore(BigDecimal.valueOf(120.00));
		exerciseRepository.save(exam);

		populateSampleHsk1Structure(teacherId, exam);

		return getExamDetail(exam.getId(), false);
	}

	private void populateSampleHsk1Structure(Long teacherId, ExerciseEntity exam) {
		// 1. PHẦN NGHE (听力)
		ExerciseSectionEntity listeningSection = new ExerciseSectionEntity(exam, "听力 - Phần Nghe", 1);
		exerciseSectionRepository.save(listeningSection);

		// Nghe Part 1: LISTEN_IMAGE_3 (1–5)
		QuestionGroupEntity lGroup1 = new QuestionGroupEntity(
				listeningSection, 1, "Phần 1 (Câu 1–5)",
				"听录音，选出与所听内容相符的图片 (Nghe và chọn 1 trong 3 hình ảnh A/B/C)",
				"LISTEN_IMAGE_3", null
		);
		questionGroupRepository.save(lGroup1);

		createListeningImage3Questions(teacherId, exam, listeningSection, lGroup1);

		// Nghe Part 2: LISTEN_MCQ_3 (6–10)
		QuestionGroupEntity lGroup2 = new QuestionGroupEntity(
				listeningSection, 2, "Phần 2 (Câu 6–10)",
				"听句子或对话，选择正确答案 (Nghe và chọn đáp án A/B/C)",
				"LISTEN_MCQ_3", null
		);
		questionGroupRepository.save(lGroup2);

		createListeningMcqQuestions(teacherId, exam, listeningSection, lGroup2);

		// Nghe Part 3: LISTEN_IMAGE_MATCH (11–15)
		String listeningSharedImagesJson = """
			{
				"options": [
					{"key": "A", "imageUrl": "https://images.unsplash.com/photo-1580582932707-520aed937b7b?w=400", "description": "Trường học (学校)"},
					{"key": "B", "imageUrl": "https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?w=400", "description": "Bệnh viện (医院)"},
					{"key": "C", "imageUrl": "https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=400", "description": "Cửa hàng (商店)"},
					{"key": "D", "imageUrl": "https://images.unsplash.com/photo-1515165562839-978bbcf18277?w=400", "description": "Nhà ga xe lửa (火车站)"},
					{"key": "E", "imageUrl": "https://images.unsplash.com/photo-1436491865332-7a61a109cc05?w=400", "description": "Sân bay (机场)"},
					{"key": "F", "imageUrl": "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=400", "description": "Nhà ăn/Quán ăn (饭馆) - Distractor"}
				]
			}
		""";
		QuestionGroupEntity lGroup3 = new QuestionGroupEntity(
				listeningSection, 3, "Phần 3 (Câu 11–15)",
				"听录音，从A-F六幅图中选出与所听内容相符的图片 (Nghe và ghép với 1 trong 6 hình ảnh A–F, 1 hình dư)",
				"LISTEN_IMAGE_MATCH", listeningSharedImagesJson
		);
		questionGroupRepository.save(lGroup3);

		createListeningImageMatchQuestions(teacherId, exam, listeningSection, lGroup3);

		// Nghe Part 4: LISTEN_COMPREHENSION (16–20)
		QuestionGroupEntity lGroup4 = new QuestionGroupEntity(
				listeningSection, 4, "Phần 4 (Câu 16–20)",
				"听简短对话和问句，选择正确答案 (Nghe hội thoại ngắn và trả lời câu hỏi A/B/C)",
				"LISTEN_COMPREHENSION", null
		);
		questionGroupRepository.save(lGroup4);

		createListeningComprehensionQuestions(teacherId, exam, listeningSection, lGroup4);

		// 2. PHẦN ĐỌC (阅读)
		ExerciseSectionEntity readingSection = new ExerciseSectionEntity(exam, "阅读 - Phần Đọc", 2);
		exerciseSectionRepository.save(readingSection);

		// Đọc Part 1: READ_IMAGE_MATCH (21–25)
		String readingSharedImagesJson = """
			{
				"options": [
					{"key": "A", "imageUrl": "https://images.unsplash.com/photo-1544717305-2782549b5136?w=400", "description": "Cô gái uống trà (喝茶)"},
					{"key": "B", "imageUrl": "https://images.unsplash.com/photo-1576867757603-05b134ebc379?w=400", "description": "Bé trai ăn cơm (吃米饭)"},
					{"key": "C", "imageUrl": "https://images.unsplash.com/photo-1509062522246-3755977927d7?w=400", "description": "Thầy giáo viết chữ trên bảng (写字)"},
					{"key": "D", "imageUrl": "https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=400", "description": "Đá bóng (踢足球)"},
					{"key": "E", "imageUrl": "https://images.unsplash.com/photo-1520206183501-b80df61043c2?w=400", "description": "Ngủ trên giường (睡觉)"},
					{"key": "F", "imageUrl": "https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?w=400", "description": "Con mèo phơi nắng (小猫) - Distractor"}
				]
			}
		""";
		QuestionGroupEntity rGroup1 = new QuestionGroupEntity(
				readingSection, 1, "Phần 1 (Câu 21–25)",
				"阅读句子，选出对应的图片 (Đọc 5 câu, ghép với 1 trong 6 hình ảnh A–F, 1 hình dư)",
				"READ_IMAGE_MATCH", readingSharedImagesJson
		);
		questionGroupRepository.save(rGroup1);

		createReadingImageMatchQuestions(teacherId, exam, readingSection, rGroup1);

		// Đọc Part 2: READ_QA_MATCH (26–30)
		String readingSharedQaJson = """
			{
				"options": [
					{"key": "A", "text": "没关系，不客气。", "pinyin": "Méi guānxi, bù kèqi."},
					{"key": "B", "text": "我学了一年了。", "pinyin": "Wǒ xué le yì nián le."},
					{"key": "C", "text": "桌子上有三个苹果。", "pinyin": "Zhuōzi shàng yǒu sān gè píngguǒ."},
					{"key": "D", "text": "他是我大学同学。", "pinyin": "Tā shì wǒ dàxué tóngxué."},
					{"key": "E", "text": "现在差五分十二点。", "pinyin": "Xiànzài chà wǔ fēn shí'èr diǎn."},
					{"key": "F", "text": "明天我们不上课。", "pinyin": "Míngtiān wǒmen bù shàngkè. (Distractor)"}
				]
			}
		""";
		QuestionGroupEntity rGroup2 = new QuestionGroupEntity(
				readingSection, 2, "Phần 2 (Câu 26–30)",
				"阅读问句，从A-F中选出最恰当的应答 (5 câu hỏi, chọn câu trả lời tương ứng từ 6 lựa chọn A–F, 1 lựa chọn dư)",
				"READ_QA_MATCH", readingSharedQaJson
		);
		questionGroupRepository.save(rGroup2);

		createReadingQaMatchQuestions(teacherId, exam, readingSection, rGroup2);

		// Đọc Part 3: READ_WORD_BANK (31–35)
		String readingSharedWordsJson = """
			{
				"options": [
					{"key": "A", "text": "看", "pinyin": "kàn"},
					{"key": "B", "text": "在", "pinyin": "zài"},
					{"key": "C", "text": "高兴", "pinyin": "gāoxìng"},
					{"key": "D", "text": "漂亮", "pinyin": "piàoliang"},
					{"key": "E", "text": "多少", "pinyin": "duōshao"},
					{"key": "F", "text": "吃", "pinyin": "chī (Distractor)"}
				]
			}
		""";
		QuestionGroupEntity rGroup3 = new QuestionGroupEntity(
				readingSection, 3, "Phần 3 (Câu 31–35)",
				"选词填空，从词库A-F中选择合适的词语补全句子 (5 câu điền từ từ kho 6 từ A–F, 1 từ dư)",
				"READ_WORD_BANK", readingSharedWordsJson
		);
		questionGroupRepository.save(rGroup3);

		createReadingWordBankQuestions(teacherId, exam, readingSection, rGroup3);

		// Đọc Part 4: READ_COMPREHENSION (36–40)
		String readingPassageJson = """
			{
				"passage": "我家有四口人：爸爸、妈妈、哥哥和我。爸爸是医生，在医院工作；妈妈是老师，在学校教英语。哥哥比我大三岁，他喜欢打篮球。我今年十岁，是一名小学生。我们家还有一只小狗，名叫点点，非常可爱。",
				"pinyin": "Wǒ jiā yǒu sì kǒu rén: bàba, māma, gēge hé wǒ. Bàba shì yīshēng, zài yīyuàn gōngzuò; māma shì lǎoshī, zài xuéxiào jiāo yīngyǔ. Gēge bǐ wǒ dà sān suì, tā xǐhuan dǎ lánqiú. Wǒ jīnnián shí suì, shì yì míng xiǎoxuéshēng. Wǒmen jiā hái yǒu yì zhī xiǎogǒu, míng jiào Diǎndian, fēicháng kě'ài."
			}
		""";
		QuestionGroupEntity rGroup4 = new QuestionGroupEntity(
				readingSection, 4, "Phần 4 (Câu 36–40)",
				"阅读短文，回答下列问题 (Đọc đoạn văn ngắn và chọn đáp án A/B/C)",
				"READ_COMPREHENSION", readingPassageJson
		);
		questionGroupRepository.save(rGroup4);

		createReadingComprehensionQuestions(teacherId, exam, readingSection, rGroup4);
	}

	// ==================== CÁC PHƯƠNG THỨC TẠO DỮ LIỆU CÂU HỎI MẪU ====================

	private void createListeningImage3Questions(Long teacherId, ExerciseEntity exam, ExerciseSectionEntity section, QuestionGroupEntity group) {
		String defaultAudio = "https://actions.google.com/sounds/v1/speech/chinese_sample.ogg";
		String[][] data = {
				{"听力第1题: 苹果 (píngguǒ)", defaultAudio, "píngguǒ", "A", "Giải thích: 所听内容为'苹果'，A为苹果图片。", "https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?w=200", "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=200", "https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?w=200"},
				{"听力第2题: 看书 (kàn shū)", defaultAudio, "kàn shū", "B", "Giải thích: 所听内容为'看书'，B为看书图片。", "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=200", "https://images.unsplash.com/photo-1497633762265-9d179a990aa6?w=200", "https://images.unsplash.com/photo-1436491865332-7a61a109cc05?w=200"},
				{"听力第3题: 喝水 (hē shuǐ)", defaultAudio, "hē shuǐ", "A", "Giải thích: 所听内容为'喝水'，A为喝水图片。", "https://images.unsplash.com/photo-1544717305-2782549b5136?w=200", "https://images.unsplash.com/photo-1520206183501-b80df61043c2?w=200", "https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=200"},
				{"听力第4题: 猫 (māo)", defaultAudio, "māo", "B", "Giải thích: 所听内容为'猫'，B为猫咪图片。", "https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?w=200", "https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?w=200", "https://images.unsplash.com/photo-1522069169874-c58ec4b76be5?w=200"},
				{"听力第5题: 飞机 (fēijī)", defaultAudio, "fēijī", "C", "Giải thích: 所听内容为'飞机'，C为飞机图片。", "https://images.unsplash.com/photo-1515165562839-978bbcf18277?w=200", "https://images.unsplash.com/photo-1485965120184-e220f721d03e?w=200", "https://images.unsplash.com/photo-1436491865332-7a61a109cc05?w=200"}
		};

		for (int i = 0; i < data.length; i++) {
			int sortOrder = i + 1;
			String[] row = data[i];
			QuestionEntity q = new QuestionEntity();
			q.setOwnerId(teacherId);
			q.setType(QuestionType.MCQ);
			q.setContent(row[0]);
			q.setExplanation(row[4]);
			q.setPayload(buildQuestionPayload(row[1], row[2], row[3]));

			QuestionOptionEntity optA = new QuestionOptionEntity("A", "A".equals(row[3]), 1, row[5]);
			optA.setQuestion(q);
			QuestionOptionEntity optB = new QuestionOptionEntity("B", "B".equals(row[3]), 2, row[6]);
			optB.setQuestion(q);
			QuestionOptionEntity optC = new QuestionOptionEntity("C", "C".equals(row[3]), 3, row[7]);
			optC.setQuestion(q);

			q.getOptions().add(optA);
			q.getOptions().add(optB);
			q.getOptions().add(optC);
			questionRepository.save(q);

			ExerciseQuestionEntity eq = new ExerciseQuestionEntity(exam, section, group, q, BigDecimal.valueOf(5.00), sortOrder);
			exerciseQuestionRepository.save(eq);
		}
	}

	private void createListeningMcqQuestions(Long teacherId, ExerciseEntity exam, ExerciseSectionEntity section, QuestionGroupEntity group) {
		String defaultAudio = "https://actions.google.com/sounds/v1/speech/chinese_sample.ogg";
		String[][] data = {
				{"你好！(Nǐ hǎo!)", defaultAudio, "Nǐ hǎo!", "B", "Đáp lại lời chào '你好' là '你好'。", "再见 (Zàijiàn)", "你好 (Nǐ hǎo)", "谢谢 (Xièxie)"},
				{"你叫什么名字？(Nǐ jiào shénme míngzi?)", defaultAudio, "Nǐ jiào shénme míngzi?", "A", "Hỏi tên '你叫什么名字' trả lời '我叫李明'。", "我叫李明 (Wǒ jiào Lǐ Míng)", "他是老师 (Tā shì lǎoshī)", "很高兴 (Hěn gāoxìng)"},
				{"今天星期几？(Jīntiān xīngqī jǐ?)", defaultAudio, "Jīntiān xīngqī jǐ?", "B", "Hỏi thứ '星期几' trả lời '星期三'。", "三号 (Sān hào)", "星期三 (Xīngqīsān)", "三点 (Sān diǎn)"},
				{"你想吃什么？(Nǐ xiǎng chī shénme?)", defaultAudio, "Nǐ xiǎng chī shénme?", "A", "Hỏi món ăn '想吃什么' trả lời '米饭'。", "米饭 (Mǐfàn)", "喝茶 (Hē chá)", "去学校 (Qù xuéxiào)"},
				{"他是哪国人？(Tā shì nǎ guó rén?)", defaultAudio, "Tā shì nǎ guó rén?", "A", "Hỏi quốc tịch '哪国人' trả lời '中国人'。", "中国人 (Zhōngguó rén)", "在家 (Zài jiā)", "八岁 (Bā suì)"}
		};

		for (int i = 0; i < data.length; i++) {
			int sortOrder = 6 + i;
			String[] row = data[i];
			QuestionEntity q = new QuestionEntity();
			q.setOwnerId(teacherId);
			q.setType(QuestionType.MCQ);
			q.setContent(row[0]);
			q.setExplanation(row[4]);
			q.setPayload(buildQuestionPayload(row[1], row[2], row[3]));

			QuestionOptionEntity optA = new QuestionOptionEntity(row[5], "A".equals(row[3]), 1);
			optA.setQuestion(q);
			QuestionOptionEntity optB = new QuestionOptionEntity(row[6], "B".equals(row[3]), 2);
			optB.setQuestion(q);
			QuestionOptionEntity optC = new QuestionOptionEntity(row[7], "C".equals(row[3]), 3);
			optC.setQuestion(q);

			q.getOptions().add(optA);
			q.getOptions().add(optB);
			q.getOptions().add(optC);
			questionRepository.save(q);

			ExerciseQuestionEntity eq = new ExerciseQuestionEntity(exam, section, group, q, BigDecimal.valueOf(5.00), sortOrder);
			exerciseQuestionRepository.save(eq);
		}
	}

	private void createListeningImageMatchQuestions(Long teacherId, ExerciseEntity exam, ExerciseSectionEntity section, QuestionGroupEntity group) {
		String defaultAudio = "https://actions.google.com/sounds/v1/speech/chinese_sample.ogg";
		String[][] data = {
				{"听力句1: 我去学校学汉语。", defaultAudio, "Wǒ qù xuéxiào xué hànyǔ.", "A", "Giải thích: 提到'学校' (Trường học), chọn ảnh A."},
				{"听力句2: 他在医院工作。", defaultAudio, "Tā zài yīyuàn gōngzuò.", "B", "Giải thích: 提到'医院' (Bệnh viện), chọn ảnh B."},
				{"听力句3: 我想去商店买东西。", defaultAudio, "Wǒ xiǎng qù shāngdiàn mǎi dōngxi.", "C", "Giải thích: 提到'商店' (Cửa hàng), chọn ảnh C."},
				{"听力句4: 火车站怎么走？", defaultAudio, "Huǒchēzhàn zěnme zǒu?", "D", "Giải thích: 提到'火车站' (Nhà ga), chọn ảnh D."},
				{"听力句5: 我们在机场等你。", defaultAudio, "Wǒmen zài jīchǎng děng nǐ.", "E", "Giải thích: 提到'机场' (Sân bay), chọn ảnh E."}
		};

		for (int i = 0; i < data.length; i++) {
			int sortOrder = 11 + i;
			String[] row = data[i];
			QuestionEntity q = new QuestionEntity();
			q.setOwnerId(teacherId);
			q.setType(QuestionType.MCQ);
			q.setContent(row[0]);
			q.setExplanation(row[4]);
			q.setPayload(buildQuestionPayload(row[1], row[2], row[3]));
			questionRepository.save(q);

			ExerciseQuestionEntity eq = new ExerciseQuestionEntity(exam, section, group, q, BigDecimal.valueOf(5.00), sortOrder);
			exerciseQuestionRepository.save(eq);
		}
	}

	private void createListeningComprehensionQuestions(Long teacherId, ExerciseEntity exam, ExerciseSectionEntity section, QuestionGroupEntity group) {
		String defaultAudio = "https://actions.google.com/sounds/v1/speech/chinese_sample.ogg";
		String[][] data = {
				{"男：请喝茶。女：谢谢！问：女的在做什么？", defaultAudio, "Nán: Qǐng hē chá. Nǚ: Xièxie! Wèn: Nǚ de zài zuò shénme?", "A", "Giải thích: Nam mời uống trà và nữ cảm ơn -> 女的在喝茶。", "喝茶 (Hē chá)", "吃饭 (Chī fàn)", "买水果 (Mǎi shuǐguǒ)"},
				{"男：这本书多少钱？女：十五块。问：这本书多少钱？", defaultAudio, "Nán: Zhè běn shū duōshao qián? Nǚ: Shíwǔ kuài. Wèn: Zhè běn shū duōshao qián?", "B", "Giải thích: 15 đồng = 十五块 -> chọn B.", "5块 (Wǔ kuài)", "15块 (Shíwǔ kuài)", "50块 (Wǔshí kuài)"},
				{"男：你女儿几岁了？女：她今年六岁了。问：女儿多大了？", defaultAudio, "Nán: Nǐ nǚ'ér jǐ suì le? Nǚ: Tā jīnnián liù suì le. Wèn: Nǚ'ér duō dà le?", "B", "Giải thích: 6 tuổi = 六岁 -> chọn B.", "4岁 (Sì suì)", "6岁 (Liù suì)", "8岁 (Bā suì)"},
				{"男：明天天气怎么样？女：明天下雨，很冷。问：明天天气如何？", defaultAudio, "Nán: Míngtiān tiānqì zěnmeyàng? Nǚ: Míngtiān xiàyǔ, hěn lěng. Wèn: Míngtiān tiānqì rúhé?", "A", "Giải thích: 明天下雨 -> chọn A.", "下雨 (Xiàyǔ)", "晴天 (Qíngtiān)", "很热 (Hěn rè)"},
				{"男：现在几点了？女：现在上午十点十分。问：现在几点？", defaultAudio, "Nán: Xiànzài jǐ diǎn le? Nǚ: Xiànzài shàngwǔ shí diǎn shí fēn. Wèn: Xiànzài jǐ diǎn?", "B", "Giải thích: 10:10 = 十点十分 -> chọn B.", "9:10", "10:10", "10:50"}
		};

		for (int i = 0; i < data.length; i++) {
			int sortOrder = 16 + i;
			String[] row = data[i];
			QuestionEntity q = new QuestionEntity();
			q.setOwnerId(teacherId);
			q.setType(QuestionType.MCQ);
			q.setContent(row[0]);
			q.setExplanation(row[4]);
			q.setPayload(buildQuestionPayload(row[1], row[2], row[3]));

			QuestionOptionEntity optA = new QuestionOptionEntity(row[5], "A".equals(row[3]), 1);
			optA.setQuestion(q);
			QuestionOptionEntity optB = new QuestionOptionEntity(row[6], "B".equals(row[3]), 2);
			optB.setQuestion(q);
			QuestionOptionEntity optC = new QuestionOptionEntity(row[7], "C".equals(row[3]), 3);
			optC.setQuestion(q);

			q.getOptions().add(optA);
			q.getOptions().add(optB);
			q.getOptions().add(optC);
			questionRepository.save(q);

			ExerciseQuestionEntity eq = new ExerciseQuestionEntity(exam, section, group, q, BigDecimal.valueOf(5.00), sortOrder);
			exerciseQuestionRepository.save(eq);
		}
	}

	private void createReadingImageMatchQuestions(Long teacherId, ExerciseEntity exam, ExerciseSectionEntity section, QuestionGroupEntity group) {
		String[][] data = {
				{"她喜欢喝中国茶。", "Tā xǐhuan hē zhōngguó chá.", "A", "Giải thích: '喝茶' nghĩa là uống trà, tương ứng với hình A."},
				{"弟弟在吃米饭。", "Dìdi zài chī mǐfàn.", "B", "Giải thích: '吃米饭' nghĩa là ăn cơm, tương ứng với hình B."},
				{"王老师在黑板上写字。", "Wáng lǎoshī zài hēibǎn shàng xiězì.", "C", "Giải thích: '写字' nghĩa là viết chữ, tương ứng với hình C."},
				{"他们都在操场踢足球。", "Tāmen dōu zài cāochǎng tī zúqiú.", "D", "Giải thích: '踢足球' nghĩa là đá bóng, tương ứng với hình D."},
				{"太累了，他很早就睡觉了。", "Tài lèi le, tā hěn zǎo jiù shuìjiào le.", "E", "Giải thích: '睡觉' nghĩa là đi ngủ, tương ứng với hình E."}
		};

		for (int i = 0; i < data.length; i++) {
			int sortOrder = 21 + i;
			String[] row = data[i];
			QuestionEntity q = new QuestionEntity();
			q.setOwnerId(teacherId);
			q.setType(QuestionType.MCQ);
			q.setContent(row[0]);
			q.setExplanation(row[3]);
			q.setPayload(buildQuestionPayload(null, row[1], row[2]));
			questionRepository.save(q);

			ExerciseQuestionEntity eq = new ExerciseQuestionEntity(exam, section, group, q, BigDecimal.valueOf(5.00), sortOrder);
			exerciseQuestionRepository.save(eq);
		}
	}

	private void createReadingQaMatchQuestions(Long teacherId, ExerciseEntity exam, ExerciseSectionEntity section, QuestionGroupEntity group) {
		String[][] data = {
				{"你学汉语多长时间了？", "Nǐ xué hànyǔ duō cháng shíjiān le?", "B", "Giải thích: Hỏi thời gian học -> '我学了一年了' (Đáp án B)."},
				{"桌子上有什么？", "Zhuōzi shàng yǒu shénme?", "C", "Giải thích: Hỏi trên bàn có gì -> '桌子上有三个苹果' (Đáp án C)."},
				{"那个高个子男生是谁？", "Nàge gāo gèzi nánshēng shì shéi?", "D", "Giải thích: Hỏi là ai -> '他是我大学同学' (Đáp án D)."},
				{"请问现在几点？", "Qǐngwèn xiànzài jǐ diǎn?", "E", "Giải thích: Hỏi giờ -> '现在差五分十二点' (Đáp án E)."},
				{"非常感谢你的帮助！", "Fēicháng gǎnxiè nǐ de bāngzhù!", "A", "Giải thích: Đáp lại cảm ơn -> '没关系，不客气' (Đáp án A)."}
		};

		for (int i = 0; i < data.length; i++) {
			int sortOrder = 26 + i;
			String[] row = data[i];
			QuestionEntity q = new QuestionEntity();
			q.setOwnerId(teacherId);
			q.setType(QuestionType.MCQ);
			q.setContent(row[0]);
			q.setExplanation(row[3]);
			q.setPayload(buildQuestionPayload(null, row[1], row[2]));
			questionRepository.save(q);

			ExerciseQuestionEntity eq = new ExerciseQuestionEntity(exam, section, group, q, BigDecimal.valueOf(5.00), sortOrder);
			exerciseQuestionRepository.save(eq);
		}
	}

	private void createReadingWordBankQuestions(Long teacherId, ExerciseEntity exam, ExerciseSectionEntity section, QuestionGroupEntity group) {
		String[][] data = {
				{"今天认识你，我非常______。", "Jīntiān rènshi nǐ, wǒ fēicháng ______.", "C", "Giải thích: Điền '高兴' (gāoxìng) tạo thành câu quen thuộc: Rất vui được gặp bạn."},
				{"请问这件衣服______钱？", "Qǐngwèn zhè jiàn yīfu ______ qián?", "E", "Giải thích: Điền '多少' (duōshao) tạo thành câu hỏi giá: bao nhiêu tiền."},
				{"你妈妈买的这朵花真______。", "Nǐ māma mǎi de zhè duǒ huā zhēn ______.", "D", "Giải thích: Điền '漂亮' (piàoliang) khen bông hoa rất đẹp."},
				{"我周末喜欢在家______电影。", "Wǒ zhōumò xǐhuan zài jiā ______ diànyǐng.", "A", "Giải thích: Điền '看' (kàn) kết hợp với 电影: xem phim."},
				{"爸爸现在不______家，他去上班了。", "Bàba xiànzài bù ______ jiā, tā qù shàngbān le.", "B", "Giải thích: Điền '在' (zài) chỉ nơi chốn: không ở nhà."}
		};

		for (int i = 0; i < data.length; i++) {
			int sortOrder = 31 + i;
			String[] row = data[i];
			QuestionEntity q = new QuestionEntity();
			q.setOwnerId(teacherId);
			q.setType(QuestionType.MCQ);
			q.setContent(row[0]);
			q.setExplanation(row[3]);
			q.setPayload(buildQuestionPayload(null, row[1], row[2]));
			questionRepository.save(q);

			ExerciseQuestionEntity eq = new ExerciseQuestionEntity(exam, section, group, q, BigDecimal.valueOf(5.00), sortOrder);
			exerciseQuestionRepository.save(eq);
		}
	}

	private void createReadingComprehensionQuestions(Long teacherId, ExerciseEntity exam, ExerciseSectionEntity section, QuestionGroupEntity group) {
		String[][] data = {
				{"我家一共有几口人？", "Wǒ jiā yígòng yǒu jǐ kǒu rén?", "B", "Giải thích: Đoạn văn viết: '我家有四口人：爸爸、妈妈、哥哥和我' -> 4 người.", "三口 (Sān kǒu)", "四口 (Sì kǒu)", "五口 (Wǔ kǒu)"},
				{"爸爸在哪里工作？", "Bàba zài nǎlǐ gōngzuò?", "C", "Giải thích: Đoạn văn viết: '爸爸是医生，在医院工作' -> 医院.", "学校 (Xuéxiào)", "商店 (Shāngdiàn)", "医院 (Yīyuàn)"},
				{"妈妈是教什么科目的老师？", "Māma shì jiāo shénme kēmù de lǎoshī?", "B", "Giải thích: Đoạn văn viết: '妈妈是老师，在学校教英语' -> 英语.", "汉语 (Hànyǔ)", "英语 (Yīngyǔ)", "体育 (Tǐyù)"},
				{"哥哥喜欢做什么？", "Gēge xǐhuan zuò shénme?", "A", "Giải thích: Đoạn văn viết: '他喜欢打篮球' -> 打篮球.", "打篮球 (Dǎ lánqiú)", "踢足球 (Tī zúqiú)", "游泳 (Yóuyǒng)"},
				{"小狗的名字叫什么？", "Xiǎogǒu de míngzi jiào shénme?", "B", "Giải thích: Đoạn văn viết: '名叫点点，非常可爱' -> 点点.", "乐乐 (Lèlè)", "点点 (Diǎndian)", "花花 (Huāhuā)"}
		};

		for (int i = 0; i < data.length; i++) {
			int sortOrder = 36 + i;
			String[] row = data[i];
			QuestionEntity q = new QuestionEntity();
			q.setOwnerId(teacherId);
			q.setType(QuestionType.MCQ);
			q.setContent(row[0]);
			q.setExplanation(row[3]);
			q.setPayload(buildQuestionPayload(null, row[1], row[2]));

			QuestionOptionEntity optA = new QuestionOptionEntity(row[4], "A".equals(row[2]), 1);
			optA.setQuestion(q);
			QuestionOptionEntity optB = new QuestionOptionEntity(row[5], "B".equals(row[2]), 2);
			optB.setQuestion(q);
			QuestionOptionEntity optC = new QuestionOptionEntity(row[6], "C".equals(row[2]), 3);
			optC.setQuestion(q);

			q.getOptions().add(optA);
			q.getOptions().add(optB);
			q.getOptions().add(optC);
			questionRepository.save(q);

			ExerciseQuestionEntity eq = new ExerciseQuestionEntity(exam, section, group, q, BigDecimal.valueOf(5.00), sortOrder);
			exerciseQuestionRepository.save(eq);
		}
	}

	// ==================== HELPER METHODS ====================

	private BigDecimal defaultPointsForPart(Integer hskLevel, String formatCode, boolean isWritingPart) {
		if (HskExamTemplateBlueprint.FORMAT_SPEAK_REPEAT.equalsIgnoreCase(formatCode)) {
			return BigDecimal.valueOf(5.00).setScale(2, RoundingMode.HALF_UP);
		}
		if (HskExamTemplateBlueprint.FORMAT_SPEAK_RETELL.equalsIgnoreCase(formatCode)) {
			return BigDecimal.valueOf(20.00).setScale(2, RoundingMode.HALF_UP);
		}
		if (HskExamTemplateBlueprint.FORMAT_SPEAK_PICTURE_DESC.equalsIgnoreCase(formatCode)) {
			return Objects.equals(hskLevel, 4)
					? BigDecimal.valueOf(20.00).setScale(2, RoundingMode.HALF_UP)
					: BigDecimal.valueOf(6.00).setScale(2, RoundingMode.HALF_UP);
		}
		if (HskExamTemplateBlueprint.FORMAT_SPEAK_OPEN_RESPONSE.equalsIgnoreCase(formatCode)) {
			return Objects.equals(hskLevel, 4)
					? BigDecimal.valueOf(20.00).setScale(2, RoundingMode.HALF_UP)
					: BigDecimal.valueOf(15.00).setScale(2, RoundingMode.HALF_UP);
		}
		if (HskExamTemplateBlueprint.FORMAT_WRITE_SHORT_ESSAY.equalsIgnoreCase(formatCode)) {
			return BigDecimal.valueOf(50.00).setScale(2, RoundingMode.HALF_UP);
		}
		if (isWritingPart) {
			return BigDecimal.valueOf(10.00).setScale(2, RoundingMode.HALF_UP);
		}
		if (Objects.equals(hskLevel, 4)) {
			return BigDecimal.valueOf(3.13).setScale(2, RoundingMode.HALF_UP);
		}
		if (Objects.equals(hskLevel, 3)) {
			return BigDecimal.valueOf(3.33).setScale(2, RoundingMode.HALF_UP);
		}
		if (Objects.equals(hskLevel, 2)) {
			return BigDecimal.valueOf(4.00).setScale(2, RoundingMode.HALF_UP);
		}
		return BigDecimal.valueOf(5.00).setScale(2, RoundingMode.HALF_UP);
	}

	private int resolvePrepSeconds(String formatCode, Integer requested, Integer existing) {
		if (requested != null && requested >= 0) return requested;
		if (existing != null && existing >= 0) return existing;
		if (HskExamTemplateBlueprint.FORMAT_SPEAK_RETELL.equalsIgnoreCase(formatCode)) return 15;
		if (HskExamTemplateBlueprint.FORMAT_SPEAK_PICTURE_DESC.equalsIgnoreCase(formatCode)) return 10;
		if (HskExamTemplateBlueprint.FORMAT_SPEAK_OPEN_RESPONSE.equalsIgnoreCase(formatCode)) return 30;
		return 0;
	}

	private int resolveSpeakSeconds(String formatCode, Integer requested, Integer existing) {
		if (requested != null && requested > 0) return requested;
		if (existing != null && existing > 0) return existing;
		if (HskExamTemplateBlueprint.FORMAT_SPEAK_RETELL.equalsIgnoreCase(formatCode)) return 60;
		if (HskExamTemplateBlueprint.FORMAT_SPEAK_PICTURE_DESC.equalsIgnoreCase(formatCode)) return 15;
		if (HskExamTemplateBlueprint.FORMAT_SPEAK_OPEN_RESPONSE.equalsIgnoreCase(formatCode)) return 90;
		return 10;
	}

	private Integer resolveMinChars(String formatCode, Integer requested, Integer existing) {
		if (!HskExamTemplateBlueprint.isEssayWritingFormat(formatCode)) {
			return null;
		}
		if (requested != null && requested > 0) return requested;
		if (existing != null && existing > 0) return existing;
		return 80;
	}

	private String resolveSkillType(ExerciseSectionEntity sec, List<QuestionGroupEntity> groups) {
		if (groups != null) {
			for (QuestionGroupEntity g : groups) {
				String code = g.getFormatCode();
				if (HskExamTemplateBlueprint.isSpeakingFormat(code)) {
					return "SPEAKING";
				}
				if (HskExamTemplateBlueprint.isWritingFormat(code)) {
					return "WRITING";
				}
				if (code != null && code.toUpperCase(Locale.ROOT).startsWith("LISTEN_")) {
					return "LISTENING";
				}
			}
		}
		String name = sec.getName() != null ? sec.getName() : "";
		if (name.contains("Nói") || name.contains("口语")) {
			return "SPEAKING";
		}
		if (name.contains("Viết") || name.contains("书写")) {
			return "WRITING";
		}
		if (name.contains("Nghe") || name.contains("听力")) {
			return "LISTENING";
		}
		return "READING";
	}

	private List<String> extractAcceptedAnswers(String rawCorrectText, List<String> rawAcceptedAnswers) {
		Set<String> unique = new LinkedHashSet<>();
		if (rawAcceptedAnswers != null && !rawAcceptedAnswers.isEmpty()) {
			for (String item : rawAcceptedAnswers) {
				addSplitAnswers(item, unique);
			}
		} else if (rawCorrectText != null && !rawCorrectText.isBlank()) {
			addSplitAnswers(rawCorrectText, unique);
		}
		return new ArrayList<>(unique);
	}

	private void addSplitAnswers(String raw, Set<String> target) {
		if (raw == null || raw.isBlank()) return;
		for (String part : raw.split("[|｜;；]")) {
			String cleaned = trimToNull(part);
			if (cleaned != null) {
				target.add(cleaned);
			}
		}
	}

	private String buildSpeakingQuestionPayload(
			String audioUrl,
			String imageUrl,
			String pinyin,
			String primaryReferenceText,
			List<String> referenceAnswers,
			int prepSeconds,
			int speakSeconds
	) {
		try {
			Map<String, Object> map = new LinkedHashMap<>();
			if (audioUrl != null) map.put("audioUrl", audioUrl);
			if (imageUrl != null) map.put("imageUrl", imageUrl);
			if (pinyin != null) map.put("pinyin", pinyin);
			if (primaryReferenceText != null) map.put("correctText", primaryReferenceText);
			if (referenceAnswers != null && !referenceAnswers.isEmpty()) {
				map.put("acceptedAnswers", referenceAnswers);
			}
			map.put("prepSeconds", Math.max(0, prepSeconds));
			map.put("speakSeconds", Math.max(5, speakSeconds));
			return objectMapper.writeValueAsString(map);
		} catch (Exception e) {
			return null;
		}
	}

	private String buildWritingQuestionPayload(
			String pinyin,
			String imageUrl,
			String primaryCorrectText,
			List<String> acceptedAnswers,
			boolean aiFlexibleGrading,
			Integer minChars
	) {
		try {
			Map<String, Object> map = new LinkedHashMap<>();
			if (pinyin != null) map.put("pinyin", pinyin);
			if (imageUrl != null) map.put("imageUrl", imageUrl);
			if (minChars != null && minChars > 0) map.put("minChars", minChars);
			if (primaryCorrectText != null) map.put("correctText", primaryCorrectText);
			if (acceptedAnswers != null && !acceptedAnswers.isEmpty()) {
				map.put("acceptedAnswers", acceptedAnswers);
			}
			map.put("aiFlexibleGrading", aiFlexibleGrading);
			// Đồng bộ định dạng blanks của FillBlankPayloadDto để tương thích 100% với luồng xem bài nộp lớp học
			if (primaryCorrectText != null) {
				List<String> extras = acceptedAnswers != null && acceptedAnswers.size() > 1
						? acceptedAnswers.subList(1, acceptedAnswers.size())
						: List.of();
				Map<String, Object> blank = new LinkedHashMap<>();
				blank.put("index", 1);
				blank.put("correctAnswer", primaryCorrectText);
				blank.put("acceptableAnswers", extras);
				map.put("blanks", List.of(blank));
			}
			return objectMapper.writeValueAsString(map);
		} catch (Exception e) {
			return null;
		}
	}

	private String normalizeChineseAnswer(String raw) {
		if (raw == null) return "";
		String noSpace = raw.replaceAll("[\\s\\u3000\\u00A0]+", "");
		return noSpace
				.replaceAll("[。．.，,、？！?!；;：:（）()\\[\\]【】“”\"'‘’]", "")
				.trim()
				.toLowerCase(Locale.ROOT);
	}

	private boolean matchesWritingAnswer(String studentText, String primaryCorrectText, List<String> acceptedAnswers) {
		String normalizedStudent = normalizeChineseAnswer(studentText);
		if (normalizedStudent.isEmpty()) {
			return false;
		}
		List<String> candidates = new ArrayList<>();
		if (acceptedAnswers != null && !acceptedAnswers.isEmpty()) {
			candidates.addAll(acceptedAnswers);
		} else if (primaryCorrectText != null && !primaryCorrectText.isBlank()) {
			candidates.add(primaryCorrectText);
		}
		for (String expected : candidates) {
			String normalizedExpected = normalizeChineseAnswer(expected);
			if (!normalizedExpected.isEmpty() && normalizedExpected.equals(normalizedStudent)) {
				return true;
			}
		}
		return false;
	}

	private String buildQuestionPayload(String audioUrl, String pinyin, String correctKey) {
		try {
			Map<String, Object> map = new HashMap<>();
			if (audioUrl != null) map.put("audioUrl", audioUrl);
			if (pinyin != null) map.put("pinyin", pinyin);
			if (correctKey != null) map.put("correctKey", correctKey);
			return objectMapper.writeValueAsString(map);
		} catch (Exception e) {
			return null;
		}
	}

	private QuestionParsedMetadata parseQuestionMetadata(QuestionEntity q) {
		String audioUrl = null;
		String imageUrl = null;
		String pinyin = null;
		String correctKey = null;
		Long correctOptionId = null;
		String correctText = null;
		List<String> acceptedAnswers = new ArrayList<>();
		boolean aiFlexibleGrading = true;
		Integer prepSeconds = null;
		Integer speakSeconds = null;
		Integer minChars = null;

		if (q.getPayload() != null && !q.getPayload().isBlank()) {
			try {
				JsonNode node = objectMapper.readTree(q.getPayload());
				if (node.hasNonNull("audioUrl")) audioUrl = trimToNull(node.get("audioUrl").asText());
				if (node.hasNonNull("imageUrl")) imageUrl = trimToNull(node.get("imageUrl").asText());
				if (node.hasNonNull("pinyin")) pinyin = node.get("pinyin").asText();
				if (node.hasNonNull("correctKey")) correctKey = node.get("correctKey").asText();
				if (node.hasNonNull("correctText")) correctText = trimToNull(node.get("correctText").asText());
				if (node.hasNonNull("aiFlexibleGrading")) {
					aiFlexibleGrading = node.get("aiFlexibleGrading").asBoolean(true);
				}
				if (node.hasNonNull("prepSeconds")) prepSeconds = node.get("prepSeconds").asInt();
				if (node.hasNonNull("speakSeconds")) speakSeconds = node.get("speakSeconds").asInt();
				if (node.hasNonNull("minChars")) minChars = node.get("minChars").asInt();
				if (node.has("acceptedAnswers") && node.get("acceptedAnswers").isArray()) {
					Set<String> seen = new LinkedHashSet<>();
					for (JsonNode ansNode : node.get("acceptedAnswers")) {
						String val = trimToNull(ansNode.asText());
						if (val != null) seen.add(val);
					}
					acceptedAnswers = new ArrayList<>(seen);
				}
				if (acceptedAnswers.isEmpty() && correctText != null) {
					acceptedAnswers = extractAcceptedAnswers(correctText, null);
				}
				// Fallback đọc từ cấu trúc blanks của FillBlankPayloadDto nếu có
				if (acceptedAnswers.isEmpty() && node.has("blanks") && node.get("blanks").isArray() && !node.get("blanks").isEmpty()) {
					JsonNode blank0 = node.get("blanks").get(0);
					Set<String> seen = new LinkedHashSet<>();
					if (blank0.hasNonNull("correctAnswer")) {
						String c = trimToNull(blank0.get("correctAnswer").asText());
						if (c != null) seen.add(c);
					}
					if (blank0.has("acceptableAnswers") && blank0.get("acceptableAnswers").isArray()) {
						for (JsonNode accNode : blank0.get("acceptableAnswers")) {
							String a = trimToNull(accNode.asText());
							if (a != null) seen.add(a);
						}
					}
					acceptedAnswers = new ArrayList<>(seen);
				}
				if (correctText == null && !acceptedAnswers.isEmpty()) {
					correctText = acceptedAnswers.get(0);
				}
			} catch (Exception ignored) {
			}
		}

		if (q.getOptions() != null) {
			for (int idx = 0; idx < q.getOptions().size(); idx++) {
				QuestionOptionEntity opt = q.getOptions().get(idx);
				if (opt.isCorrect()) {
					correctOptionId = opt.getId();
					if (correctKey == null) {
						char labelChar = (char) ('A' + idx);
						correctKey = String.valueOf(labelChar);
					}
					break;
				}
			}
		}

		return new QuestionParsedMetadata(
				audioUrl, imageUrl, pinyin, correctKey, correctOptionId,
				correctText, acceptedAnswers, aiFlexibleGrading, prepSeconds, speakSeconds, minChars
		);
	}

	private List<Hsk30QuestionOptionDto> mapQuestionOptions(QuestionEntity q) {
		if (q.getOptions() == null || q.getOptions().isEmpty()) {
			return Collections.emptyList();
		}
		List<Hsk30QuestionOptionDto> list = new ArrayList<>();
		for (int i = 0; i < q.getOptions().size(); i++) {
			QuestionOptionEntity opt = q.getOptions().get(i);
			String label = String.valueOf((char) ('A' + i));
			list.add(new Hsk30QuestionOptionDto(opt.getId(), label, opt.getContent(), opt.getImageUrl()));
		}
		return list;
	}

	private GroupParsedData parseGroupData(String sharedDataJson) {
		if (sharedDataJson == null || sharedDataJson.isBlank()) {
			return new GroupParsedData(Collections.emptyList(), null);
		}
		try {
			JsonNode root = objectMapper.readTree(sharedDataJson);
			List<Hsk30SharedOptionItem> options = new ArrayList<>();
			if (root.has("options") && root.get("options").isArray()) {
				for (JsonNode item : root.get("options")) {
					String key = item.hasNonNull("key") ? item.get("key").asText() : "";
					String imageUrl = item.hasNonNull("imageUrl") ? item.get("imageUrl").asText() : null;
					String text = item.hasNonNull("text") ? item.get("text").asText() : null;
					String pinyin = item.hasNonNull("pinyin") ? item.get("pinyin").asText() : null;
					String description = item.hasNonNull("description") ? item.get("description").asText() : null;
					options.add(new Hsk30SharedOptionItem(key, imageUrl, text, pinyin, description));
				}
			}
			String passage = root.hasNonNull("passage") ? root.get("passage").asText() : null;
			return new GroupParsedData(options, passage);
		} catch (Exception e) {
			log.warn("Could not parse group shared data: {}", e.getMessage());
			return new GroupParsedData(Collections.emptyList(), null);
		}
	}

	private record SpeakingQuestionContext(String formatCode, String referenceText) {}
	private record VerifiedSpeakingSubmission(
			String transcript,
			double overallScore,
			double accuracyScore,
			double fluencyScore,
			double completenessScore,
			String feedback
	) {}
	private record QuestionParsedMetadata(
			String audioUrl,
			String imageUrl,
			String pinyin,
			String correctKey,
			Long correctOptionId,
			String correctText,
			List<String> acceptedAnswers,
			boolean aiFlexibleGrading,
			Integer prepSeconds,
			Integer speakSeconds,
			Integer minChars
	) {}
	private record GroupParsedData(List<Hsk30SharedOptionItem> options, String passage) {}
	private record SubmitQuestionSnapshot(
			Long questionId,
			int questionNumber,
			String content,
			String explanation,
			BigDecimal points,
			QuestionParsedMetadata meta
	) {}
	private record SubmitPartSnapshot(
			Long groupId,
			int partNumber,
			String title,
			String instruction,
			String formatCode,
			String sharedData,
			List<Hsk30SharedOptionItem> sharedOptions,
			String passage,
			boolean isWritingPart,
			boolean isSpeakingPart,
			List<SubmitQuestionSnapshot> questions
	) {}
	private record SubmitSectionSnapshot(
			Long sectionId,
			String name,
			String skillType,
			int sortOrder,
			List<SubmitPartSnapshot> parts
	) {}
	private record ExamSubmitSnapshot(
			Long examId,
			String title,
			Integer hskLevel,
			String hskStandard,
			ExamDifficultyLevel difficultyLevel,
			BigDecimal totalPoints,
			BigDecimal passingScore,
			int totalQuestionCount,
			List<SubmitSectionSnapshot> sections,
			List<HskWritingAiGrader.WritingGradingCandidate> aiCandidates,
			List<HskSpeakingAiGrader.SpeakingGradingCandidate> speakingAiCandidates,
			Map<Long, VerifiedSpeakingSubmission> verifiedSpeakingByQId
	) {}
}
