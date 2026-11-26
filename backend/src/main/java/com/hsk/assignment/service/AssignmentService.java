package com.hsk.assignment.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hsk.account.domain.RoleCode;
import com.hsk.account.domain.UserEntity;
import com.hsk.account.repository.UserRepository;
import com.hsk.account.repository.UserRoleRepository;
import com.hsk.assignment.domain.AssignmentEntity;
import com.hsk.assignment.domain.AssignmentStatus;
import com.hsk.assignment.dto.AssignExerciseRequest;
import com.hsk.assignment.dto.AssignmentDetailResponse;
import com.hsk.assignment.dto.AssignmentResponse;
import com.hsk.assignment.dto.AssignmentSnapshotOptionDto;
import com.hsk.assignment.dto.AssignmentSnapshotQuestionDto;
import com.hsk.assignment.repository.AssignmentRepository;
import com.hsk.classroom.domain.ClassEntity;
import com.hsk.classroom.domain.ClassMemberEntity;
import com.hsk.classroom.domain.ClassMemberStatus;
import com.hsk.classroom.repository.ClassMemberRepository;
import com.hsk.classroom.repository.ClassRepository;
import com.hsk.common.api.ApiErrorCode;
import com.hsk.common.api.ApiException;
import com.hsk.common.audit.AuditLogService;
import com.hsk.exercise.domain.ExerciseEntity;
import com.hsk.exercise.domain.ExerciseQuestionEntity;
import com.hsk.exercise.repository.ExerciseRepository;
import com.hsk.question.domain.QuestionEntity;
import com.hsk.question.domain.QuestionOptionEntity;
import com.hsk.assignment.domain.AssignmentSubmissionEntity;
import com.hsk.assignment.domain.StudentAssignmentStatus;
import com.hsk.assignment.domain.SubmissionStatus;
import com.hsk.assignment.dto.StudentAssignmentDetailResponse;
import com.hsk.assignment.dto.StudentAssignmentResponse;
import com.hsk.assignment.repository.AssignmentSubmissionRepository;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.hsk.assignment.domain.AssignmentStudentOverrideEntity;
import com.hsk.assignment.repository.AssignmentStudentOverrideRepository;

/**
 * Dịch vụ xử lý giao bài cho lớp (HTT-06-CN-001) và xem bài được giao cho học sinh (HTT-06-CN-002).
 * Tuân thủ nghiêm ngặt các quy tắc QTN-01 (cách ly theo lớp), QTN-02 (học sinh chỉ xem dữ liệu của mình),
 * QTN-09 (điều kiện bài tập), QTN-10 (bản chụp snapshot bất biến), QTN-18 (học sinh chỉ xem bài của lớp mình),
 * và QTN-19 (quyền sở hữu).
 */
@Service
public class AssignmentService {

	private final AssignmentRepository assignmentRepository;
	private final AssignmentSubmissionRepository submissionRepository;
	private final AssignmentStudentOverrideRepository overrideRepository;
	private final ExerciseRepository exerciseRepository;
	private final ClassRepository classRepository;
	private final ClassMemberRepository classMemberRepository;
	private final UserRepository userRepository;
	private final UserRoleRepository userRoleRepository;
	private final AuditLogService auditLogService;
	private final ObjectMapper objectMapper;

	public AssignmentService(
			AssignmentRepository assignmentRepository,
			AssignmentSubmissionRepository submissionRepository,
			AssignmentStudentOverrideRepository overrideRepository,
			ExerciseRepository exerciseRepository,
			ClassRepository classRepository,
			ClassMemberRepository classMemberRepository,
			UserRepository userRepository,
			UserRoleRepository userRoleRepository,
			AuditLogService auditLogService
	) {
		this.assignmentRepository = assignmentRepository;
		this.submissionRepository = submissionRepository;
		this.overrideRepository = overrideRepository;
		this.exerciseRepository = exerciseRepository;
		this.classRepository = classRepository;
		this.classMemberRepository = classMemberRepository;
		this.userRepository = userRepository;
		this.userRoleRepository = userRoleRepository;
		this.auditLogService = auditLogService;
		this.objectMapper = new ObjectMapper();
	}

	/**
	 * HTT-06-CN-001 / TC-01 -> TC-12: Giao bài tập cho lớp học.
	 */
	@Transactional
	public AssignmentResponse assignExercise(Long teacherId, AssignExerciseRequest request) {
		assertTeacherOrAdmin(teacherId);

		// TC-05: Kiểm tra dữ liệu bắt buộc
		if (request == null) {
			throw new ApiException(ApiErrorCode.MALFORMED_REQUEST_BODY);
		}
		if (request.classId() == null) {
			throw new ApiException(ApiErrorCode.ASSIGNMENT_CLASS_REQUIRED);
		}
		if (request.dueTime() == null) {
			throw new ApiException(ApiErrorCode.ASSIGNMENT_DUE_DATE_REQUIRED);
		}
		if (request.exerciseId() == null) {
			throw new ApiException(ApiErrorCode.EXERCISE_NOT_FOUND);
		}

		UserEntity teacher = userRepository.findById(teacherId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.UNAUTHORIZED));

		// 1. Kiểm tra bài tập
		ExerciseEntity exercise = exerciseRepository.findById(request.exerciseId())
				.orElseThrow(() -> new ApiException(ApiErrorCode.EXERCISE_NOT_FOUND));

		// QTN-19 / TC-08: Bài tập phải thuộc quyền sở hữu của giáo viên
		boolean isAdmin = userRoleRepository.existsByUser_IdAndRole_Code(teacherId, RoleCode.ADMIN);
		if (!exercise.getOwnerId().equals(teacherId) && !isAdmin) {
			throw new ApiException(ApiErrorCode.ACCESS_DENIED_EXERCISE);
		}

		// QTN-09 / TC-04: Bài tập phải có ít nhất 1 câu hỏi
		if (exercise.getQuestions() == null || exercise.getQuestions().isEmpty()) {
			throw new ApiException(ApiErrorCode.ASSIGNMENT_EXERCISE_EMPTY);
		}

		// Đề chuẩn HSK 3.0 phải được xuất bản (READY) mới được giao cho lớp
		if ("HSK_3_0".equalsIgnoreCase(exercise.getHskStandard())
				&& exercise.getStatus() == com.hsk.exercise.domain.ExerciseStatus.DRAFT) {
			throw new ApiException(ApiErrorCode.VALIDATION_FAILED, "Đề thi HSK 3.0 đang ở trạng thái Bản nháp, vui lòng xuất bản trước khi giao cho lớp");
		}

		// 2. Kiểm tra lớp học
		ClassEntity classroom = classRepository.findById(request.classId())
				.orElseThrow(() -> new ApiException(ApiErrorCode.CLASS_NOT_FOUND));

		// QTN-01 / TC-07: Giáo viên chỉ được thao tác trên lớp do mình phụ trách
		if (!classroom.getTeacher().getId().equals(teacherId) && !isAdmin) {
			throw new ApiException(ApiErrorCode.FORBIDDEN);
		}

		// TC-06: Lớp đã lưu trữ không được phép giao bài
		if (classroom.isArchived()) {
			throw new ApiException(ApiErrorCode.CLASS_ALREADY_ARCHIVED);
		}

		// 3. Xử lý thời gian bắt đầu và hạn nộp (QTN-09 / TC-02, TC-03)
		Instant now = Instant.now();
		Instant startTime = request.startTime() != null ? request.startTime() : now;
		Instant dueTime = request.dueTime();

		// TC-03: Hạn nộp phải sau thời điểm bắt đầu/thời điểm giao
		if (!dueTime.isAfter(startTime)) {
			throw new ApiException(ApiErrorCode.ASSIGNMENT_DUE_DATE_INVALID);
		}

		// Xác định trạng thái ban đầu (TC-01, TC-02)
		AssignmentStatus initialStatus = startTime.isAfter(now)
				? AssignmentStatus.SCHEDULED
				: AssignmentStatus.ACTIVE;

		// 4. Tạo bản chụp snapshot câu hỏi, đáp án, điểm số (QTN-10 / TC-10, TC-12)
		List<AssignmentSnapshotQuestionDto> snapshotQuestions = buildSnapshotQuestions(exercise);
		String snapshotJson;
		try {
			snapshotJson = objectMapper.writeValueAsString(snapshotQuestions);
		} catch (JsonProcessingException e) {
			throw new ApiException(ApiErrorCode.INTERNAL_ERROR, "Không thể đóng gói bản chụp câu hỏi bài tập");
		}

		// 5. Lưu phiên giao bài
		AssignmentEntity assignment = new AssignmentEntity(
				exercise,
				classroom,
				teacher,
				exercise.getTitle(),
				exercise.getDescription(),
				startTime,
				dueTime,
				exercise.getTotalPoints(),
				initialStatus,
				snapshotJson
		);
		AssignmentEntity saved = assignmentRepository.save(assignment);

		// 6. Ghi nhật ký Audit Log (TC-10)
		auditLogService.record(
				teacher,
				"ASSIGN_EXERCISE",
				"ASSIGNMENT",
				saved.getId().toString(),
				"Giáo viên " + teacher.getEmail() + " đã giao bài tập '" + exercise.getTitle() + "' cho lớp '" + classroom.getTitle() + "' (Hạn: " + dueTime + ")"
		);

		return mapToResponse(saved, snapshotQuestions.size());
	}

	/**
	 * Lấy danh sách bài tập đã giao cho một lớp học (HTT-06-CN-001).
	 * Học sinh chỉ thấy bài đã tới thời điểm bắt đầu hoặc bài còn hạn nộp (TC-02, TC-09).
	 */
	@Transactional(readOnly = true)
	public List<AssignmentResponse> getAssignmentsForClass(Long userId, Long classId) {
		ClassEntity classroom = classRepository.findById(classId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.CLASS_NOT_FOUND));

		boolean isAdmin = userRoleRepository.existsByUser_IdAndRole_Code(userId, RoleCode.ADMIN);
		boolean isTeacherOwner = classroom.getTeacher().getId().equals(userId);

		List<AssignmentEntity> assignments = assignmentRepository.findByClassroom_IdOrderByCreatedAtDesc(classId);

		// Nếu là giáo viên phụ trách hoặc quản trị viên -> xem toàn bộ
		if (isTeacherOwner || isAdmin) {
			return assignments.stream()
					.map(this::mapToResponse)
					.toList();
		}

		// Nếu là học sinh: kiểm tra quyền thành viên lớp
		ClassMemberEntity member = classMemberRepository.findByClassroom_IdAndStudent_Id(classId, userId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.FORBIDDEN));

		if (member.getStatus() != ClassMemberStatus.ACTIVE) {
			throw new ApiException(ApiErrorCode.FORBIDDEN);
		}

		Instant now = Instant.now();
		// Học sinh chỉ thấy các bài tập không phải trạng thái lên lịch trong tương lai (TC-02),
		// hoặc các bài còn hạn nộp (TC-09: học sinh vào sau vẫn thấy bài còn hạn nộp), loại trừ bài đã hủy hoặc lưu trữ
		return assignments.stream()
				.filter(a -> a.getStatus() != AssignmentStatus.ARCHIVED && a.getStatus() != AssignmentStatus.CANCELLED)
				.filter(a -> {
					// Nếu bài đã bắt đầu (startTime <= now) -> học sinh được thấy
					if (!a.getStartTime().isAfter(now)) {
						return true;
					}
					// Nếu bài chưa bắt đầu nhưng còn hạn nộp trong tương lai và trạng thái SCHEDULED -> ẩn khỏi danh sách làm bài học sinh
					return false;
				})
				.map(this::mapToResponse)
				.toList();
	}

	/**
	 * Xem chi tiết lần giao bài kèm nội dung câu hỏi snapshot (QTN-10).
	 */
	@Transactional(readOnly = true)
	public AssignmentDetailResponse getAssignmentDetail(Long userId, Long assignmentId) {
		AssignmentEntity assignment = assignmentRepository.findById(assignmentId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.ASSIGNMENT_NOT_FOUND));

		ClassEntity classroom = assignment.getClassroom();
		boolean isAdmin = userRoleRepository.existsByUser_IdAndRole_Code(userId, RoleCode.ADMIN);
		boolean isTeacherOwner = classroom.getTeacher().getId().equals(userId);

		if (!isTeacherOwner && !isAdmin) {
			// Kiểm tra quyền học sinh
			ClassMemberEntity member = classMemberRepository.findByClassroom_IdAndStudent_Id(classroom.getId(), userId)
					.orElseThrow(() -> new ApiException(ApiErrorCode.FORBIDDEN));
			if (member.getStatus() != ClassMemberStatus.ACTIVE) {
				throw new ApiException(ApiErrorCode.FORBIDDEN);
			}

			// Nếu bài tập được lên lịch trong tương lai mà chưa tới giờ -> học sinh chưa được xem nội dung câu hỏi (TC-02)
			if (assignment.getStartTime().isAfter(Instant.now())) {
				throw new ApiException(ApiErrorCode.FORBIDDEN, "Bài tập chưa đến thời gian mở làm bài");
			}
		}

		List<AssignmentSnapshotQuestionDto> questions = parseSnapshotQuestions(assignment.getSnapshotData());

		return new AssignmentDetailResponse(
				assignment.getId(),
				assignment.getExercise().getId(),
				classroom.getId(),
				classroom.getTitle(),
				assignment.getTeacher().getId(),
				assignment.getTitle(),
				assignment.getDescription(),
				assignment.getStartTime(),
				assignment.getDueTime(),
				assignment.getTotalPoints(),
				resolveCurrentStatus(assignment),
				questions.size(),
				questions,
				assignment.getCreatedAt()
		);
	}

	/**
	 * HTT-06-CN-002 & HTT-06-CN-008: Lấy danh sách bài tập của lớp kèm trạng thái cá nhân hóa cho học sinh.
	 * Tuân thủ QTN-18 (chỉ học sinh trong lớp mới xem được) và QTN-02 (học sinh chỉ thấy bài nộp và điểm của mình).
	 * Tích hợp gia hạn cá nhân và cấp lượt làm lại (HTT-06-CN-008).
	 * Tránh N+1 query bằng batch fetching danh sách submissions và overrides của học sinh trong lớp.
	 */
	@Transactional(readOnly = true)
	public List<StudentAssignmentResponse> getStudentAssignmentsForClass(Long studentId, Long classId) {
		ClassEntity classroom = classRepository.findById(classId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.CLASS_NOT_FOUND));

		// QTN-18: Học sinh bắt buộc phải là thành viên đang hoạt động của lớp
		ClassMemberEntity member = classMemberRepository.findByClassroom_IdAndStudent_Id(classId, studentId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.FORBIDDEN));
		if (member.getStatus() != ClassMemberStatus.ACTIVE) {
			throw new ApiException(ApiErrorCode.FORBIDDEN);
		}

		// Lấy tất cả bài tập của lớp (loại trừ các bài đã lưu trữ ARCHIVED hoặc đã hủy CANCELLED)
		List<AssignmentEntity> assignments = assignmentRepository.findByClassroom_IdOrderByCreatedAtDesc(classId);

		// Batch fetch tất cả submission của học sinh này trong lớp để chống N+1 query
		List<AssignmentSubmissionEntity> submissions = submissionRepository.findByAssignment_Classroom_IdAndStudent_Id(classId, studentId);
		Map<Long, List<AssignmentSubmissionEntity>> submissionsMap = submissions.stream()
				.collect(Collectors.groupingBy(s -> s.getAssignment().getId()));

		// Batch fetch overrides của học sinh này trong lớp
		List<AssignmentStudentOverrideEntity> overrides = overrideRepository.findByAssignment_Classroom_IdAndStudent_Id(classId, studentId);
		Map<Long, AssignmentStudentOverrideEntity> overrideMap = overrides.stream()
				.collect(Collectors.toMap(o -> o.getAssignment().getId(), o -> o, (o1, o2) -> o1));

		Instant now = Instant.now();

		return assignments.stream()
				.filter(a -> a.getStatus() != AssignmentStatus.ARCHIVED && a.getStatus() != AssignmentStatus.CANCELLED)
				.map(a -> {
					List<AssignmentSubmissionEntity> aSubs = submissionsMap.getOrDefault(a.getId(), Collections.emptyList());
					AssignmentSubmissionEntity latestSub = aSubs.stream()
							.max(java.util.Comparator.comparingInt(AssignmentSubmissionEntity::getAttemptNumber))
							.orElse(null);

					AssignmentStudentOverrideEntity override = overrideMap.get(a.getId());
					Instant effectiveDueTime = (override != null && override.getExtendedDueTime() != null)
							? override.getExtendedDueTime()
							: a.getDueTime();
					int allowedAttempts = (override != null && override.getAllowedAttempts() != null)
							? override.getAllowedAttempts()
							: 1;

					BigDecimal maxScore = aSubs.stream()
							.filter(s -> s.getStatus().isCompleted())
							.map(AssignmentSubmissionEntity::getEffectiveScore)
							.filter(java.util.Objects::nonNull)
							.max(BigDecimal::compareTo)
							.orElse(latestSub != null ? latestSub.getEffectiveScore() : null);

					StudentAssignmentStatus status = determineStudentStatus(a, latestSub, effectiveDueTime, now);
					boolean canStart = canStudentStart(a, latestSub, aSubs.size(), allowedAttempts, effectiveDueTime, now);

					Long submissionId = latestSub != null ? latestSub.getId() : null;
					Instant submittedAt = latestSub != null ? latestSub.getSubmittedAt() : null;
					int qCount = parseSnapshotQuestions(a.getSnapshotData()).size();

					return new StudentAssignmentResponse(
							a.getId(),
							a.getExercise().getId(),
							classroom.getId(),
							classroom.getTitle(),
							a.getTitle(),
							a.getDescription(),
							a.getStartTime(),
							effectiveDueTime,
							a.getTotalPoints(),
							qCount,
							status,
							canStart,
							submissionId,
							submittedAt,
							maxScore,
							a.getExercise().getExerciseType(),
							a.getExercise().getHskStandard(),
							a.getExercise().getHskLevel()
					);
				})
				.toList();
	}

	/**
	 * HTT-06-CN-002 & HTT-06-CN-008: Xem chi tiết bài tập dưới góc nhìn học sinh.
	 * Chặn rò rỉ đề thi nếu bài chưa đến thời gian mở (UPCOMING) theo TC-03.
	 * Chặn truy cập nếu học sinh không thuộc lớp (QTN-18 / TC-05).
	 * Áp dụng hạn gia hạn và cấp lượt làm lại cá nhân (HTT-06-CN-008).
	 */
	@Transactional(readOnly = true)
	public StudentAssignmentDetailResponse getStudentAssignmentDetail(Long studentId, Long assignmentId) {
		AssignmentEntity assignment = assignmentRepository.findById(assignmentId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.ASSIGNMENT_NOT_FOUND));

		ClassEntity classroom = assignment.getClassroom();

		// QTN-18: Học sinh bắt buộc phải là thành viên đang hoạt động của lớp chứa bài tập
		ClassMemberEntity member = classMemberRepository.findByClassroom_IdAndStudent_Id(classroom.getId(), studentId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.FORBIDDEN));
		if (member.getStatus() != ClassMemberStatus.ACTIVE) {
			throw new ApiException(ApiErrorCode.FORBIDDEN);
		}

		// HTT-06-CN-009: Ẩn bài tập đã bị hủy hoặc lưu trữ khỏi học sinh
		if (assignment.getStatus() == AssignmentStatus.ARCHIVED || assignment.getStatus() == AssignmentStatus.CANCELLED) {
			throw new ApiException(ApiErrorCode.ASSIGNMENT_NOT_FOUND);
		}

		// Lấy tất cả lượt làm bài của học sinh đối với bài tập này
		List<AssignmentSubmissionEntity> aSubs = submissionRepository.findByAssignment_IdAndStudent_IdOrderByAttemptNumberDesc(assignmentId, studentId);
		AssignmentSubmissionEntity latestSub = aSubs.isEmpty() ? null : aSubs.get(0);

		// Lấy override cá nhân của học sinh nếu có
		Optional<AssignmentStudentOverrideEntity> overrideOpt = overrideRepository.findByAssignment_IdAndStudent_Id(assignmentId, studentId);
		Instant effectiveDueTime = (overrideOpt.isPresent() && overrideOpt.get().getExtendedDueTime() != null)
				? overrideOpt.get().getExtendedDueTime()
				: assignment.getDueTime();
		int allowedAttempts = (overrideOpt.isPresent() && overrideOpt.get().getAllowedAttempts() != null)
				? overrideOpt.get().getAllowedAttempts()
				: 1;

		BigDecimal maxScore = aSubs.stream()
				.filter(s -> s.getStatus().isCompleted())
				.map(AssignmentSubmissionEntity::getEffectiveScore)
				.filter(java.util.Objects::nonNull)
				.max(BigDecimal::compareTo)
				.orElse(latestSub != null ? latestSub.getEffectiveScore() : null);

		Instant now = Instant.now();
		StudentAssignmentStatus status = determineStudentStatus(assignment, latestSub, effectiveDueTime, now);
		boolean canStart = canStudentStart(assignment, latestSub, aSubs.size(), allowedAttempts, effectiveDueTime, now);

		// TC-03: Nếu bài chưa đến thời gian mở (UPCOMING) -> ẩn hoàn toàn danh sách câu hỏi để chống lộ đề
		List<AssignmentSnapshotQuestionDto> questions = (status == StudentAssignmentStatus.UPCOMING)
				? Collections.emptyList()
				: parseSnapshotQuestions(assignment.getSnapshotData());

		return new StudentAssignmentDetailResponse(
				assignment.getId(),
				assignment.getExercise().getId(),
				classroom.getId(),
				classroom.getTitle(),
				assignment.getTeacher().getId(),
				assignment.getTeacher().getFullName(),
				assignment.getTitle(),
				assignment.getDescription(),
				assignment.getStartTime(),
				effectiveDueTime,
				assignment.getTotalPoints(),
				questions.size(),
				status,
				canStart,
				latestSub != null ? latestSub.getId() : null,
				latestSub != null ? latestSub.getSubmittedAt() : null,
				maxScore,
				questions
		);
	}

	private boolean canStudentStart(AssignmentEntity assignment, AssignmentSubmissionEntity latestSub, int subCount, int allowedAttempts, Instant effectiveDueTime, Instant now) {
		if (assignment.getStartTime().isAfter(now)) {
			return false;
		}
		if (now.isAfter(effectiveDueTime)) {
			return false;
		}
		if (latestSub == null) {
			return true;
		}
		if (latestSub.getStatus() == SubmissionStatus.IN_PROGRESS) {
			return true;
		}
		if (latestSub.getStatus().isCompleted()) {
			return subCount < allowedAttempts;
		}
		return false;
	}

	private StudentAssignmentStatus determineStudentStatus(AssignmentEntity assignment, AssignmentSubmissionEntity sub, Instant effectiveDueTime, Instant now) {
		// 1. Nếu chưa đến thời gian bắt đầu
		if (assignment.getStartTime().isAfter(now)) {
			return StudentAssignmentStatus.UPCOMING;
		}

		// 2. Nếu đã hoàn tất nộp bài
		if (sub != null && sub.getStatus().isCompleted()) {
			return StudentAssignmentStatus.SUBMITTED;
		}

		// 3. Nếu đã hết hạn nộp
		if (now.isAfter(effectiveDueTime)) {
			return StudentAssignmentStatus.OVERDUE;
		}

		// 4. Nếu đang làm dở và còn trong hạn
		if (sub != null && sub.getStatus() == SubmissionStatus.IN_PROGRESS) {
			return StudentAssignmentStatus.IN_PROGRESS;
		}

		// 5. Đang mở và chưa bắt đầu
		return StudentAssignmentStatus.NOT_STARTED;
	}

	// -------------------------------------------------------------------------
	// Helpers & Snapshot Serialization
	// -------------------------------------------------------------------------

	private List<AssignmentSnapshotQuestionDto> buildSnapshotQuestions(ExerciseEntity exercise) {
		List<AssignmentSnapshotQuestionDto> result = new ArrayList<>();
		if (exercise.getQuestions() == null) {
			return result;
		}

		for (ExerciseQuestionEntity eq : exercise.getQuestions()) {
			QuestionEntity q = eq.getQuestion();
			List<AssignmentSnapshotOptionDto> options = new ArrayList<>();
			if (q.getOptions() != null) {
				for (QuestionOptionEntity opt : q.getOptions()) {
					options.add(new AssignmentSnapshotOptionDto(
							opt.getId(),
							opt.getContent(),
							opt.isCorrect(),
							opt.getSortOrder(),
							opt.getImageUrl()
					));
				}
			}

			Long sectionId = eq.getSection() != null ? eq.getSection().getId() : null;
			String sectionName = eq.getSection() != null ? eq.getSection().getName() : null;
			String audioUrl = extractAudioUrl(q.getPayload());
			String imageUrl = extractImageUrl(q.getPayload());

			result.add(new AssignmentSnapshotQuestionDto(
					q.getId(),
					q.getType() != null ? q.getType().name() : "MCQ",
					q.getContent(),
					q.getExplanation(),
					q.getPayload(),
					eq.getPoints(),
					eq.getSortOrder(),
					options,
					sectionId,
					sectionName,
					audioUrl,
					imageUrl
			));
		}
		return result;
	}

	private String extractAudioUrl(String payload) {
		if (payload == null || payload.isBlank()) return null;
		try {
			com.fasterxml.jackson.databind.JsonNode node = objectMapper.readTree(payload);
			if (node.hasNonNull("audioUrl")) {
				return node.get("audioUrl").asText();
			}
		} catch (Exception ignored) {
		}
		return null;
	}

	private String extractImageUrl(String payload) {
		if (payload == null || payload.isBlank()) return null;
		try {
			com.fasterxml.jackson.databind.JsonNode node = objectMapper.readTree(payload);
			if (node.hasNonNull("imageUrl")) {
				return node.get("imageUrl").asText();
			}
		} catch (Exception ignored) {
		}
		return null;
	}

	public List<AssignmentSnapshotQuestionDto> parseSnapshotQuestions(String json) {
		if (json == null || json.trim().isEmpty()) {
			return Collections.emptyList();
		}
		try {
			return objectMapper.readValue(json, new TypeReference<List<AssignmentSnapshotQuestionDto>>() {});
		} catch (Exception e) {
			return Collections.emptyList();
		}
	}

	private AssignmentResponse mapToResponse(AssignmentEntity entity) {
		int questionCount = 0;
		if (entity.getSnapshotData() != null) {
			questionCount = parseSnapshotQuestions(entity.getSnapshotData()).size();
		}
		return mapToResponse(entity, questionCount);
	}

	private AssignmentResponse mapToResponse(AssignmentEntity entity, int questionCount) {
		return new AssignmentResponse(
				entity.getId(),
				entity.getExercise().getId(),
				entity.getClassroom().getId(),
				entity.getClassroom().getTitle(),
				entity.getTeacher().getId(),
				entity.getTitle(),
				entity.getDescription(),
				entity.getStartTime(),
				entity.getDueTime(),
				entity.getTotalPoints(),
				resolveCurrentStatus(entity),
				questionCount,
				entity.getCreatedAt(),
				entity.getExercise().getExerciseType(),
				entity.getExercise().getHskStandard(),
				entity.getExercise().getHskLevel()
		);
	}

	/**
	 * HTT-06-CN-010 / TC-01→TC-06: Kéo dài hạn nộp của cả lần giao bài.
	 * QTY-01: Chỉ giáo viên phụ trách lớp (hoặc admin) mới được thực hiện.
	 * QTN-21: Hạn mới bắt buộc phải sau hạn hiện tại (chỉ kéo dài, không rút ngắn hay giữ nguyên).
	 * TC-03: Các lượt IN_PROGRESS tự hưởng hạn mới vì hạn lượt được tính runtime từ assignment.dueTime.
	 * TC-04: Lượt SUBMITTED/AUTO_SUBMITTED không bị mở lại (trạng thái đã completed, không touch).
	 * TC-06: Ghi Audit Log với hạn cũ, hạn mới, giáo viên và thời điểm thực hiện.
	 */
	@Transactional
	public AssignmentResponse extendAssignmentDueDate(Long teacherId, Long assignmentId, Instant newDueTime) {
		assertTeacherOrAdmin(teacherId);

		AssignmentEntity assignment = assignmentRepository.findById(assignmentId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.ASSIGNMENT_NOT_FOUND));

		ClassEntity classroom = assignment.getClassroom();
		boolean isAdmin = userRoleRepository.existsByUser_IdAndRole_Code(teacherId, RoleCode.ADMIN);
		boolean isClassTeacher = classroom.getTeacher().getId().equals(teacherId);

		// TC-05: QTN-01 — Chỉ giáo viên phụ trách lớp (hoặc admin) mới được kéo dài hạn
		if (!isClassTeacher && !isAdmin) {
			throw new ApiException(ApiErrorCode.FORBIDDEN,
					"Bạn chỉ có thể kéo dài hạn nộp của lần giao bài thuộc lớp do mình phụ trách");
		}

		// TC-04: Lần giao đã hủy không thể kéo dài hạn
		if (assignment.getStatus() == AssignmentStatus.CANCELLED) {
			throw new ApiException(ApiErrorCode.ASSIGNMENT_ALREADY_CANCELLED);
		}

		Instant oldDueTime = assignment.getDueTime();

		// TC-02: QTN-21 — Hạn mới phải sau hạn hiện tại (chỉ kéo dài, không rút ngắn)
		if (!newDueTime.isAfter(oldDueTime)) {
			throw new ApiException(ApiErrorCode.ASSIGNMENT_DUE_TIME_CANNOT_SHORTEN);
		}

		// Cập nhật hạn nộp trên lần giao bài.
		// TC-03: Lượt IN_PROGRESS tự hưởng hạn mới vì hạn lượt được tính runtime từ assignment.dueTime.
		// TC-04: Lượt SUBMITTED/AUTO_SUBMITTED không bị ảnh hưởng (trạng thái completed, không mở lại).
		assignment.setDueTime(newDueTime);
		AssignmentEntity saved = assignmentRepository.save(assignment);

		// TC-06: Ghi Audit Log với hạn cũ, hạn mới, giáo viên và thời điểm
		UserEntity teacher = userRepository.findById(teacherId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.UNAUTHORIZED));

		auditLogService.record(
				teacher,
				"EXTEND_ASSIGNMENT_DUE_DATE",
				"ASSIGNMENT",
				saved.getId().toString(),
				"Giáo viên " + teacher.getEmail()
						+ " kéo dài hạn nộp bài '" + saved.getTitle()
						+ "' (lớp: " + classroom.getTitle() + ")"
						+ " từ [" + oldDueTime + "] → [" + newDueTime + "]"
		);

		return mapToResponse(saved);
	}

	/**
	 * HTT-06-CN-009 / TC-01 -> TC-06: Hủy một lần giao bài (chuyển sang CANCELLED).
	 * QTN-01: Chỉ giáo viên phụ trách lớp (hoặc admin) mới được hủy bài.
	 * QTN-21: Chỉ được hủy khi chưa có bất kỳ học sinh nào làm bài hoặc nộp bài.
	 */
	@Transactional
	public AssignmentResponse cancelAssignment(Long teacherId, Long assignmentId) {
		assertTeacherOrAdmin(teacherId);

		AssignmentEntity assignment = assignmentRepository.findById(assignmentId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.ASSIGNMENT_NOT_FOUND));

		ClassEntity classroom = assignment.getClassroom();
		boolean isAdmin = userRoleRepository.existsByUser_IdAndRole_Code(teacherId, RoleCode.ADMIN);
		boolean isClassTeacher = classroom.getTeacher().getId().equals(teacherId);

		// TC-02: QTN-01 - Giáo viên không phụ trách lớp không được hủy bài của lớp khác
		if (!isClassTeacher && !isAdmin) {
			throw new ApiException(ApiErrorCode.FORBIDDEN, "Bạn chỉ có thể hủy lần giao bài của lớp do mình phụ trách");
		}

		// TC-06: Đã hủy trước đó
		if (assignment.getStatus() == AssignmentStatus.CANCELLED) {
			throw new ApiException(ApiErrorCode.ASSIGNMENT_ALREADY_CANCELLED);
		}

		// TC-03: QTN-21 - Đã có học sinh làm bài hoặc nộp bài -> chặn hủy
		if (submissionRepository.existsByAssignment_Id(assignmentId)) {
			throw new ApiException(ApiErrorCode.ASSIGNMENT_CANNOT_CANCEL_HAS_SUBMISSIONS);
		}

		// Chuyển trạng thái sang CANCELLED
		assignment.setStatus(AssignmentStatus.CANCELLED);
		AssignmentEntity saved = assignmentRepository.save(assignment);

		// TC-01: Ghi nhật ký Audit Log
		UserEntity teacher = userRepository.findById(teacherId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.UNAUTHORIZED));

		auditLogService.record(
				teacher,
				"CANCEL_ASSIGNMENT",
				"ASSIGNMENT",
				saved.getId().toString(),
				"Giáo viên " + teacher.getEmail() + " đã hủy lần giao bài '" + saved.getTitle() + "' của lớp '" + classroom.getTitle() + "'"
		);

		return mapToResponse(saved);
	}

	private AssignmentStatus resolveCurrentStatus(AssignmentEntity entity) {
		if (entity.getStatus() == AssignmentStatus.CANCELLED) {
			return AssignmentStatus.CANCELLED;
		}
		if (entity.getStatus() == AssignmentStatus.ARCHIVED) {
			return AssignmentStatus.ARCHIVED;
		}
		Instant now = Instant.now();
		if (entity.getStartTime().isAfter(now)) {
			return AssignmentStatus.SCHEDULED;
		}
		if (entity.getDueTime().isBefore(now)) {
			return AssignmentStatus.CLOSED;
		}
		return AssignmentStatus.ACTIVE;
	}

	private void assertTeacherOrAdmin(Long userId) {
		boolean isTeacher = userRoleRepository.existsByUser_IdAndRole_Code(userId, RoleCode.TEACHER);
		boolean isAdmin = userRoleRepository.existsByUser_IdAndRole_Code(userId, RoleCode.ADMIN);
		if (!isTeacher && !isAdmin) {
			throw new ApiException(ApiErrorCode.TEACHER_ROLE_NOT_GRANTED);
		}
	}
}
