package com.hsk.exercise.web;

import com.hsk.account.domain.RoleCode;
import com.hsk.account.domain.UserEntity;
import com.hsk.account.repository.UserRepository;
import com.hsk.account.repository.UserRoleRepository;
import com.hsk.common.api.ApiErrorCode;
import com.hsk.common.api.ApiException;
import com.hsk.exercise.domain.ExamDifficultyLevel;
import com.hsk.exercise.dto.hsk30.CreateHsk30ExamFromTemplateRequest;
import com.hsk.exercise.dto.hsk30.Hsk30ExamDetailResponse;
import com.hsk.exercise.dto.hsk30.Hsk30ExamListItemDto;
import com.hsk.exercise.dto.hsk30.Hsk30ExamResultResponse;
import com.hsk.exercise.dto.hsk30.Hsk30ExcelImportPreviewDto;
import com.hsk.exercise.dto.hsk30.Hsk30SpeakingTranscribeResponse;
import com.hsk.exercise.dto.hsk30.Hsk30SubmitExamRequest;
import com.hsk.exercise.dto.hsk30.Hsk30TemplateSummaryDto;
import com.hsk.exercise.dto.hsk30.UpdateHsk30ExamRequest;
import com.hsk.exercise.service.Hsk30ExamService;
import com.hsk.exercise.service.Hsk30ExcelImportService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/hsk30/exams")
@Tag(name = "HSK 3.0 Exams", description = "Quản lý, khởi tạo từ mẫu chuẩn và thi thử trực tuyến đề thi HSK 3.0")
public class Hsk30ExamController {

	private final Hsk30ExamService hsk30ExamService;
	private final Hsk30ExcelImportService hsk30ExcelImportService;
	private final UserRepository userRepository;
	private final UserRoleRepository userRoleRepository;

	public Hsk30ExamController(
			Hsk30ExamService hsk30ExamService,
			Hsk30ExcelImportService hsk30ExcelImportService,
			UserRepository userRepository,
			UserRoleRepository userRoleRepository
	) {
		this.hsk30ExamService = hsk30ExamService;
		this.hsk30ExcelImportService = hsk30ExcelImportService;
		this.userRepository = userRepository;
		this.userRoleRepository = userRoleRepository;
	}

	private UserEntity requireUser(Principal principal) {
		if (principal == null || principal.getName() == null) {
			throw new ApiException(ApiErrorCode.UNAUTHORIZED);
		}
		return userRepository.findByEmail(principal.getName())
				.orElseThrow(() -> new ApiException(ApiErrorCode.UNAUTHORIZED));
	}

	private boolean isAdmin(Long userId) {
		return userRoleRepository.existsByUser_IdAndRole_Code(userId, RoleCode.ADMIN);
	}

	private boolean isTeacherOrAdmin(Long userId) {
		return isAdmin(userId) || userRoleRepository.existsByUser_IdAndRole_Code(userId, RoleCode.TEACHER);
	}

	@GetMapping("/templates")
	@Operation(summary = "Danh sách khung mẫu đề thi chuẩn HSK", description = "Trả về cấu trúc các mẫu đề HSK chuẩn hóa để giáo viên khởi tạo nhanh")
	public ResponseEntity<List<Hsk30TemplateSummaryDto>> getTemplates() {
		return ResponseEntity.ok(hsk30ExamService.getTemplates());
	}

	@GetMapping("/templates/{hskLevel}/excel")
	@PreAuthorize("hasRole('TEACHER') or hasRole('ADMIN')")
	@Operation(summary = "Tải file mẫu Excel (.xlsx) nhập nhanh đề thi HSK 3.0")
	public ResponseEntity<byte[]> downloadExcelTemplate(
			@PathVariable int hskLevel,
			@RequestParam(required = false, defaultValue = "true") boolean includeSpeaking
	) {
		byte[] bytes = hsk30ExcelImportService.generateExcelTemplate(hskLevel, includeSpeaking);
		return ResponseEntity.ok()
				.header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"HSK" + hskLevel + "_3.0_Mau_Nhap_Nhanh.xlsx\"")
				.contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
				.body(bytes);
	}

	@PostMapping(value = "/parse-excel", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	@PreAuthorize("hasRole('TEACHER') or hasRole('ADMIN')")
	@Operation(summary = "Phân tích file Excel (.xlsx) nhập nhanh nội dung đề thi HSK 3.0")
	public ResponseEntity<Hsk30ExcelImportPreviewDto> parseExcel(
			@RequestParam("file") MultipartFile file
	) {
		return ResponseEntity.ok(hsk30ExcelImportService.parseExcelFile(file));
	}

	@GetMapping
	@Operation(summary = "Danh sách đề thi HSK 3.0", description = "Học sinh chỉ thấy đề đã xuất bản (READY); giáo viên/admin truyền includeDrafts=true để thấy cả bản nháp của mình")
	public ResponseEntity<List<Hsk30ExamListItemDto>> getExams(
			@RequestParam(required = false, defaultValue = "1") Integer hskLevel,
			@RequestParam(required = false, defaultValue = "false") boolean includeDrafts,
			@RequestParam(required = false) ExamDifficultyLevel difficultyLevel,
			Principal principal
	) {
		Long viewerId = null;
		boolean admin = false;
		boolean allowDrafts = false;
		if (principal != null && principal.getName() != null) {
			UserEntity user = userRepository.findByEmail(principal.getName()).orElse(null);
			if (user != null) {
				viewerId = user.getId();
				admin = isAdmin(viewerId);
				allowDrafts = includeDrafts && isTeacherOrAdmin(viewerId);
			}
		}
		List<Hsk30ExamListItemDto> exams = hsk30ExamService.getHskExams(hskLevel, allowDrafts, viewerId, admin, difficultyLevel);
		return ResponseEntity.ok(exams);
	}

	@PostMapping("/from-template")
	@PreAuthorize("hasRole('TEACHER') or hasRole('ADMIN')")
	@Operation(summary = "Khởi tạo đề thi mới từ mẫu chuẩn HSK", description = "Tạo sẵn toàn bộ kỹ năng, các phần nhỏ và 40 khung câu hỏi ở trạng thái Bản nháp (DRAFT)")
	public ResponseEntity<Hsk30ExamDetailResponse> createExamFromTemplate(
			@Valid @RequestBody CreateHsk30ExamFromTemplateRequest request,
			Principal principal
	) {
		UserEntity teacher = requireUser(principal);
		Hsk30ExamDetailResponse created = hsk30ExamService.createExamFromTemplate(teacher.getId(), request);
		return ResponseEntity.status(HttpStatus.CREATED).body(created);
	}

	@GetMapping("/{id}")
	@PreAuthorize("hasRole('TEACHER') or hasRole('ADMIN')")
	@Operation(summary = "Xem chi tiết đề thi HSK 3.0", description = "Xem cấu trúc đề thi bao gồm đáp án (chỉ chủ sở hữu hoặc quản trị viên)")
	public ResponseEntity<Hsk30ExamDetailResponse> getExamDetail(
			@PathVariable Long id,
			Principal principal
	) {
		UserEntity viewer = requireUser(principal);
		Hsk30ExamDetailResponse exam = hsk30ExamService.getExamDetail(id, false, viewer.getId());
		return ResponseEntity.ok(exam);
	}

	@PutMapping("/{id}")
	@PreAuthorize("hasRole('TEACHER') or hasRole('ADMIN')")
	@Operation(summary = "Lưu nháp hoặc xuất bản đề thi HSK 3.0", description = "Cập nhật nội dung, hình ảnh, audio, đáp án đúng và trạng thái DRAFT/READY của đề thi")
	public ResponseEntity<Hsk30ExamDetailResponse> updateExam(
			@PathVariable Long id,
			@Valid @RequestBody UpdateHsk30ExamRequest request,
			Principal principal
	) {
		UserEntity teacher = requireUser(principal);
		Hsk30ExamDetailResponse updated = hsk30ExamService.updateExam(
				teacher.getId(),
				isAdmin(teacher.getId()),
				id,
				request
		);
		return ResponseEntity.ok(updated);
	}

	@DeleteMapping("/{id}")
	@PreAuthorize("hasRole('TEACHER') or hasRole('ADMIN')")
	@Operation(summary = "Xóa đề thi HSK 3.0", description = "Xóa đề thi nháp hoặc đề thi do giáo viên sở hữu")
	public ResponseEntity<Void> deleteExam(
			@PathVariable Long id,
			Principal principal
	) {
		UserEntity teacher = requireUser(principal);
		hsk30ExamService.deleteExam(teacher.getId(), isAdmin(teacher.getId()), id);
		return ResponseEntity.noContent().build();
	}

	@GetMapping("/{id}/take")
	@Operation(summary = "Vào phòng thi HSK 3.0", description = "Lấy đề thi cho thí sinh làm bài (chỉ mở cho đề chung của Admin hoặc đề Giáo viên đã giao cho lớp của học sinh), ẩn toàn bộ đáp án và lời giải")
	public ResponseEntity<Hsk30ExamDetailResponse> takeExam(
			@PathVariable Long id,
			Principal principal
	) {
		UserEntity viewer = requireUser(principal);
		Hsk30ExamDetailResponse exam = hsk30ExamService.getExamDetail(id, true, viewer.getId());
		return ResponseEntity.ok(exam);
	}

	@PostMapping(value = "/{id}/speaking-transcribe", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	@Operation(
			summary = "Phiên âm & chấm âm học tức thì 1 câu Bài Nói HSK 3.0",
			description = "Tiếp nhận 1 bản ghi âm trong bộ nhớ (không lưu file lên server), gọi Speech AI phiên âm & đánh giá phát âm, trả về transcript + điểm âm học kèm chữ ký HMAC xác thực."
	)
	public ResponseEntity<Hsk30SpeakingTranscribeResponse> transcribeSpeakingAnswer(
			@PathVariable Long id,
			@RequestParam("questionId") Long questionId,
			@RequestParam("audio") MultipartFile audio,
			@RequestParam(value = "durationSeconds", required = false) Double durationSeconds,
			@RequestParam(value = "clientRecognizedText", required = false) String clientRecognizedText,
			Principal principal
	) {
		UserEntity student = requireUser(principal);
		Hsk30SpeakingTranscribeResponse response = hsk30ExamService.transcribeSpeakingAnswer(
				student.getId(),
				id,
				questionId,
				audio,
				durationSeconds,
				clientRecognizedText
		);
		return ResponseEntity.ok(response);
	}

	@PostMapping("/{id}/submit")
	@Operation(summary = "Nộp bài thi HSK 3.0", description = "Chấm điểm tự động 40 câu hỏi, tính điểm phần Nghe/Đọc và trả về bảng điểm chứng chỉ")
	public ResponseEntity<Hsk30ExamResultResponse> submitExam(
			@PathVariable Long id,
			@Valid @RequestBody Hsk30SubmitExamRequest request,
			Principal principal
	) {
		UserEntity student = requireUser(principal);
		Hsk30ExamResultResponse result = hsk30ExamService.submitExam(student.getId(), id, request);
		return ResponseEntity.ok(result);
	}

	@PostMapping("/seed-sample")
	@PreAuthorize("hasRole('TEACHER') or hasRole('ADMIN')")
	@Operation(summary = "Tạo đề thi mẫu HSK 1 chuẩn HSK 3.0", description = "Tạo nhanh 1 đề thi HSK 1 gồm 40 câu hỏi chia đều 8 phần với tài nguyên hình ảnh/âm thanh đầy đủ")
	public ResponseEntity<Hsk30ExamDetailResponse> seedSampleExam(
			Principal principal
	) {
		UserEntity user = requireUser(principal);
		Hsk30ExamDetailResponse exam = hsk30ExamService.seedSampleHsk1Exam(user.getId());
		return ResponseEntity.ok(exam);
	}
}
