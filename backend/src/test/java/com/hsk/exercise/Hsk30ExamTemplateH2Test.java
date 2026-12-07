package com.hsk.exercise;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.notNullValue;
import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hsk.account.domain.RoleCode;
import com.hsk.account.domain.RoleEntity;
import com.hsk.account.domain.UserEntity;
import com.hsk.account.domain.UserRoleEntity;
import com.hsk.account.dto.RegisterStudentRequest;
import com.hsk.account.repository.RoleRepository;
import com.hsk.account.repository.UserRepository;
import com.hsk.account.repository.UserRoleRepository;
import com.hsk.account.service.RegistrationService;
import com.hsk.assignment.dto.AssignExerciseRequest;
import com.hsk.assignment.repository.AssignmentRepository;
import com.hsk.assignment.repository.AssignmentStudentOverrideRepository;
import com.hsk.assignment.repository.AssignmentSubmissionRepository;
import com.hsk.classroom.domain.ClassEntity;
import com.hsk.classroom.domain.ClassMemberEntity;
import com.hsk.classroom.repository.ClassMemberRepository;
import com.hsk.classroom.repository.ClassRepository;
import com.hsk.common.audit.AuditLogRepository;
import com.hsk.exercise.domain.ExamDifficultyLevel;
import com.hsk.exercise.domain.ExerciseStatus;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import com.hsk.exercise.dto.hsk30.CreateHsk30ExamFromTemplateRequest;
import com.hsk.exercise.dto.hsk30.Hsk30SharedOptionItem;
import com.hsk.exercise.dto.hsk30.Hsk30StudentAnswerDto;
import com.hsk.exercise.dto.hsk30.Hsk30SubmitExamRequest;
import com.hsk.exercise.dto.hsk30.UpdateHsk30ExamRequest;
import com.hsk.exercise.dto.hsk30.UpdateHsk30OptionRequest;
import com.hsk.exercise.dto.hsk30.UpdateHsk30PartRequest;
import com.hsk.exercise.dto.hsk30.UpdateHsk30QuestionRequest;
import com.hsk.exercise.repository.ExerciseQuestionRepository;
import com.hsk.exercise.repository.ExerciseRepository;
import com.hsk.exercise.repository.ExerciseSectionRepository;
import com.hsk.exercise.repository.QuestionGroupRepository;
import com.hsk.exercise.service.HskSpeakingAiGrader;
import com.hsk.exercise.service.HskSpeakingAiGrader.SpeakingAiVerdict;
import com.hsk.exercise.service.HskWritingAiGrader;
import com.hsk.exercise.service.HskWritingAiGrader.WritingAiVerdict;
import com.hsk.exercise.service.HskWritingAiGrader.WritingGradingCandidate;
import com.hsk.question.repository.QuestionOptionRepository;
import com.hsk.question.repository.QuestionRepository;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("h2")
class Hsk30ExamTemplateH2Test {

	private static final String LOGIN_URL = "/api/v1/auth/login";
	private static final String HSK30_URL = "/api/hsk30/exams";
	private static final String PASSWORD = "Password123";

	@Autowired
	private MockMvc mockMvc;

	private final ObjectMapper objectMapper = new ObjectMapper().findAndRegisterModules();

	@Autowired
	private UserRepository userRepository;
	@Autowired
	private UserRoleRepository userRoleRepository;
	@Autowired
	private RoleRepository roleRepository;
	@Autowired
	private RegistrationService registrationService;
	@Autowired
	private ExerciseRepository exerciseRepository;
	@Autowired
	private ExerciseSectionRepository exerciseSectionRepository;
	@Autowired
	private QuestionGroupRepository questionGroupRepository;
	@Autowired
	private ExerciseQuestionRepository exerciseQuestionRepository;
	@Autowired
	private QuestionRepository questionRepository;
	@Autowired
	private QuestionOptionRepository questionOptionRepository;
	@Autowired
	private AuditLogRepository auditLogRepository;
	@Autowired
	private ClassRepository classRepository;
	@Autowired
	private ClassMemberRepository classMemberRepository;
	@Autowired
	private AssignmentRepository assignmentRepository;
	@Autowired
	private AssignmentSubmissionRepository assignmentSubmissionRepository;
	@Autowired
	private AssignmentStudentOverrideRepository assignmentStudentOverrideRepository;
	@MockitoBean
	private HskWritingAiGrader writingAiGrader;
	@MockitoBean
	private HskSpeakingAiGrader speakingAiGrader;

	private String teacher1Token;
	private String teacher2Token;
	private String studentToken;
	private String outsiderStudentToken;

	@BeforeEach
	void setUp() throws Exception {
		reset(writingAiGrader, speakingAiGrader);
		when(writingAiGrader.gradeBatch(anyList())).thenReturn(Map.of());
		when(speakingAiGrader.gradeBatch(anyList())).thenReturn(Map.of());
		tearDown();
		teacher1Token = registerAndLogin("Giáo viên 1", "tpl_teacher1@test.com", true);
		teacher2Token = registerAndLogin("Giáo viên 2", "tpl_teacher2@test.com", true);
		studentToken = registerAndLogin("Học sinh 1", "tpl_student1@test.com", false);
		outsiderStudentToken = registerAndLogin("Học sinh ngoài lớp", "tpl_outsider@test.com", false);
	}

	@AfterEach
	void tearDown() {
		assignmentSubmissionRepository.deleteAll();
		assignmentStudentOverrideRepository.deleteAll();
		assignmentRepository.deleteAll();
		classMemberRepository.deleteAll();
		classRepository.deleteAll();
		exerciseQuestionRepository.deleteAll();
		questionGroupRepository.deleteAll();
		exerciseSectionRepository.deleteAll();
		exerciseRepository.deleteAll();
		questionOptionRepository.deleteAll();
		questionRepository.deleteAll();
		auditLogRepository.deleteAll();
		userRoleRepository.deleteAll();
		userRepository.deleteAll();
	}

	private String registerAndLogin(String fullName, String email, boolean isTeacher) throws Exception {
		registrationService.registerStudent(new RegisterStudentRequest(fullName, email, PASSWORD, PASSWORD));
		if (isTeacher) {
			UserEntity user = userRepository.findByEmailIgnoreCase(email).orElseThrow();
			RoleEntity role = roleRepository.findByCode(RoleCode.TEACHER).orElseThrow();
			userRoleRepository.save(UserRoleEntity.of(user, role, null));
		}
		MvcResult res = mockMvc.perform(post(LOGIN_URL)
						.contentType(MediaType.APPLICATION_JSON)
						.content(String.format("{\"email\":\"%s\",\"password\":\"%s\"}", email, PASSWORD)))
				.andExpect(status().isOk())
				.andReturn();
		return objectMapper.readTree(res.getResponse().getContentAsString()).get("token").asText();
	}

	@Test
	@DisplayName("Khởi tạo khung đề HSK 1 (8 phần, 40 câu) -> Lưu nháp -> Xuất bản -> Học sinh thi & chấm 200/200 kèm imageUrl")
	void fullTemplateExamLifecycle_createEditPublishTakeSubmit() throws Exception {
		// 1. Lấy danh sách khung mẫu HSK (HSK 1, HSK 2, HSK 3 & HSK 4)
		mockMvc.perform(get(HSK30_URL + "/templates")
						.header("Authorization", "Bearer " + teacher1Token))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(4)))
				.andExpect(jsonPath("$[0].hskLevel", is(1)))
				.andExpect(jsonPath("$[0].totalQuestions", is(40)))
				.andExpect(jsonPath("$[0].hasSampleContent", is(true)))
				.andExpect(jsonPath("$[0].sections", hasSize(2)))
				.andExpect(jsonPath("$[1].hskLevel", is(2)))
				.andExpect(jsonPath("$[1].totalQuestions", is(60)))
				.andExpect(jsonPath("$[1].totalPoints", is(300.0)))
				.andExpect(jsonPath("$[1].passingScore", is(180.0)))
				.andExpect(jsonPath("$[1].hasSampleContent", is(false)))
				.andExpect(jsonPath("$[1].sections", hasSize(3)));

		// 2. Tạo đề từ mẫu khung trống HSK 1 (mặc định DRAFT)
		CreateHsk30ExamFromTemplateRequest createReq = new CreateHsk30ExamFromTemplateRequest(
				1,
				"Đề kiểm tra HSK 1 Tháng 11",
				"Đề tự soạn theo chuẩn HSK 1 bản 3.0",
				40,
				BigDecimal.valueOf(120),
				false
		);

		MvcResult createdRes = mockMvc.perform(post(HSK30_URL + "/from-template")
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(createReq)))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.status", is("DRAFT")))
				.andExpect(jsonPath("$.totalQuestions", is(40)))
				.andExpect(jsonPath("$.sections", hasSize(2)))
				.andExpect(jsonPath("$.sections[0].parts", hasSize(4)))
				.andExpect(jsonPath("$.sections[1].parts", hasSize(4)))
				.andReturn();

		JsonNode examJson = objectMapper.readTree(createdRes.getResponse().getContentAsString());
		long examId = examJson.get("id").asLong();

		// 3. Học sinh không thấy đề DRAFT và không thể vào thi đề DRAFT
		mockMvc.perform(get(HSK30_URL + "?hskLevel=1")
						.header("Authorization", "Bearer " + studentToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(0)));

		mockMvc.perform(get(HSK30_URL + "/" + examId + "/take")
						.header("Authorization", "Bearer " + studentToken))
				.andExpect(status().isForbidden());

		// 4. Giáo viên 1 gọi includeDrafts=true thì thấy đề DRAFT của mình; Giáo viên 2 không thấy
		mockMvc.perform(get(HSK30_URL + "?hskLevel=1&includeDrafts=true")
						.header("Authorization", "Bearer " + teacher1Token))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(1)))
				.andExpect(jsonPath("$[0].status", is("DRAFT")));

		mockMvc.perform(get(HSK30_URL + "?hskLevel=1&includeDrafts=true")
						.header("Authorization", "Bearer " + teacher2Token))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(0)));

		// 5. Không thể xuất bản READY khi chưa điền nội dung & đáp án
		UpdateHsk30ExamRequest incompletePublishReq = new UpdateHsk30ExamRequest(
				"Đề kiểm tra HSK 1 Tháng 11",
				"Mô tả",
				40,
				BigDecimal.valueOf(120),
				ExerciseStatus.READY,
				List.of()
		);
		mockMvc.perform(put(HSK30_URL + "/" + examId)
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(incompletePublishReq)))
				.andExpect(status().isBadRequest());

		// 6. Giáo viên 1 điền đầy đủ 8 phần / 40 câu (kèm ảnh option A/B/C ở Nghe Phần 1 + audio) và xuất bản READY
		List<UpdateHsk30PartRequest> partUpdates = new ArrayList<>();
		List<Hsk30StudentAnswerDto> perfectAnswers = new ArrayList<>();

		for (JsonNode section : examJson.get("sections")) {
			for (JsonNode part : section.get("parts")) {
				long groupId = part.get("groupId").asLong();
				String formatCode = part.get("formatCode").asText();

				List<Hsk30SharedOptionItem> sharedOptions = null;
				if (part.has("sharedOptions") && part.get("sharedOptions").isArray() && !part.get("sharedOptions").isEmpty()) {
					sharedOptions = new ArrayList<>();
					for (JsonNode sOpt : part.get("sharedOptions")) {
						String key = sOpt.get("key").asText();
						sharedOptions.add(new Hsk30SharedOptionItem(
								key,
								formatCode.contains("IMAGE") ? "/uploads/img_" + key + ".png" : null,
								formatCode.contains("IMAGE") ? null : "Từ " + key,
								"pinyin " + key,
								"Mô tả " + key
						));
					}
				}

				List<UpdateHsk30QuestionRequest> qUpdates = new ArrayList<>();
				int qIdxInPart = 0;
				for (JsonNode qNode : part.get("questions")) {
					long qId = qNode.get("questionId").asLong();
					int qNum = qNode.get("questionNumber").asInt();
					String correctKey = formatCode.contains("MATCH") || "READ_WORD_BANK".equals(formatCode)
							? String.valueOf((char) ('A' + qIdxInPart))
							: "A";

					List<UpdateHsk30OptionRequest> optUpdates = null;
					if (qNode.has("options") && qNode.get("options").isArray() && !qNode.get("options").isEmpty()) {
						optUpdates = new ArrayList<>();
						for (JsonNode optNode : qNode.get("options")) {
							String lbl = optNode.get("label").asText();
							optUpdates.add(new UpdateHsk30OptionRequest(
									optNode.get("id").asLong(),
									lbl,
									"LISTEN_IMAGE_3".equals(formatCode) ? lbl : "Đáp án " + lbl + " câu " + qNum,
									"LISTEN_IMAGE_3".equals(formatCode) ? "/uploads/part1_q" + qNum + "_" + lbl + ".png" : null
							));
						}
					}

					qUpdates.add(new UpdateHsk30QuestionRequest(
							qId,
							"Nội dung câu " + qNum,
							"pīnyīn " + qNum,
							formatCode.startsWith("LISTEN") ? "/uploads/audio_q" + qNum + ".mp3" : null,
							correctKey,
							"Giải thích câu " + qNum,
							BigDecimal.valueOf(5.00),
							optUpdates
					));

					perfectAnswers.add(new Hsk30StudentAnswerDto(qId, null, correctKey));
					qIdxInPart++;
				}

				partUpdates.add(new UpdateHsk30PartRequest(
						groupId,
						part.get("title").asText(),
						part.get("instruction").asText(),
						sharedOptions,
						"READ_COMPREHENSION".equals(formatCode) ? "Đoạn văn ngắn HSK 1" : null,
						qUpdates
				));
			}
		}

		UpdateHsk30ExamRequest publishReq = new UpdateHsk30ExamRequest(
				"Đề kiểm tra HSK 1 Tháng 11 (Hoàn chỉnh)",
				"Đủ 40 câu có ảnh và audio",
				40,
				BigDecimal.valueOf(120),
				ExerciseStatus.READY,
				partUpdates
		);

		mockMvc.perform(put(HSK30_URL + "/" + examId)
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(publishReq)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.status", is("READY")))
				.andExpect(jsonPath("$.totalPoints", is(200.0)))
				.andExpect(jsonPath("$.sections[0].parts[0].questions[0].options[0].imageUrl", is("/uploads/part1_q1_A.png")));

		// 7. Cô lập tài liệu Giáo viên: Học sinh CHƯA vào lớp được giao KHÔNG thấy đề ở thư viện chung và bị chặn 403 khi gọi /take hoặc /submit
		mockMvc.perform(get(HSK30_URL)
						.param("hskLevel", "1")
						.header("Authorization", "Bearer " + studentToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(0)));

		mockMvc.perform(get(HSK30_URL + "/" + examId + "/take")
						.header("Authorization", "Bearer " + studentToken))
				.andExpect(status().isForbidden());

		mockMvc.perform(post(HSK30_URL + "/" + examId + "/submit")
						.header("Authorization", "Bearer " + studentToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(new Hsk30SubmitExamRequest(perfectAnswers, 900))))
				.andExpect(status().isForbidden());

		// 7b. Giáo viên 1 tạo lớp, thêm Học sinh 1 vào lớp và Giao đề HSK 3.0 cho lớp qua /api/assignments
		UserEntity teacher1User = userRepository.findByEmailIgnoreCase("tpl_teacher1@test.com").orElseThrow();
		UserEntity student1User = userRepository.findByEmailIgnoreCase("tpl_student1@test.com").orElseThrow();
		ClassEntity classroom = classRepository.save(ClassEntity.create(teacher1User, "Lớp HSK 1A", "Lớp test", "CLS101"));
		classMemberRepository.save(ClassMemberEntity.create(classroom, student1User));

		AssignExerciseRequest assignReq = new AssignExerciseRequest(
				examId,
				classroom.getId(),
				null,
				Instant.now().plus(3, ChronoUnit.DAYS)
		);
		MvcResult assignRes = mockMvc.perform(post("/api/assignments")
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(assignReq)))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.hskStandard", is("HSK_3_0")))
				.andReturn();
		long assignmentId = objectMapper.readTree(assignRes.getResponse().getContentAsString()).get("id").asLong();

		// 7c. Học sinh 1 trong lớp vào /take thành công, nộp bài kèm assignmentId đạt 200/200 và tự lưu AssignmentSubmission
		mockMvc.perform(get(HSK30_URL + "/" + examId + "/take")
						.header("Authorization", "Bearer " + studentToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.sections[0].parts[0].questions[0].audioUrl", is("/uploads/audio_q1.mp3")))
				.andExpect(jsonPath("$.sections[0].parts[0].questions[0].options[0].imageUrl", is("/uploads/part1_q1_A.png")));

		mockMvc.perform(post(HSK30_URL + "/" + examId + "/submit")
						.header("Authorization", "Bearer " + studentToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(new Hsk30SubmitExamRequest(perfectAnswers, 900, assignmentId))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.totalScore", is(200.0)))
				.andExpect(jsonPath("$.listeningScore", is(100.0)))
				.andExpect(jsonPath("$.readingScore", is(100.0)))
				.andExpect(jsonPath("$.passed", is(true)))
				.andExpect(jsonPath("$.attemptId", notNullValue()));

		// Kiểm tra tab Bài tập & Đề thi của Học sinh 1 trong lớp đã cập nhật trạng thái SUBMITTED + điểm 200
		mockMvc.perform(get("/api/assignments/classes/" + classroom.getId() + "/student")
						.header("Authorization", "Bearer " + studentToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(1)))
				.andExpect(jsonPath("$[0].hskStandard", is("HSK_3_0")))
				.andExpect(jsonPath("$[0].studentStatus", is("SUBMITTED")))
				.andExpect(jsonPath("$[0].score", is(200.0)));

		// Học sinh ngoài lớp vẫn bị chặn 403 FORBIDDEN
		mockMvc.perform(get(HSK30_URL + "/" + examId + "/take")
						.header("Authorization", "Bearer " + outsiderStudentToken))
				.andExpect(status().isForbidden());

		// 8. Kiểm tra phân quyền: Học sinh & Giáo viên 2 không được sửa hoặc xóa đề của Giáo viên 1
		mockMvc.perform(delete(HSK30_URL + "/" + examId)
						.header("Authorization", "Bearer " + studentToken))
				.andExpect(status().isForbidden());

		mockMvc.perform(delete(HSK30_URL + "/" + examId)
						.header("Authorization", "Bearer " + teacher2Token))
				.andExpect(status().isForbidden());

		// Dọn assignment trước khi kiểm tra xóa đề gốc
		assignmentSubmissionRepository.deleteAll();
		assignmentRepository.deleteAll();

		// 9. Giáo viên 1 xóa đề thành công
		mockMvc.perform(delete(HSK30_URL + "/" + examId)
						.header("Authorization", "Bearer " + teacher1Token))
				.andExpect(status().isNoContent());

		assertEquals(0, exerciseRepository.count());
	}

	@Test
	@DisplayName("Hợp nhất Bài tập & Đề thi của Giáo viên + Tự do thêm/xóa câu hỏi trong đề mẫu HSK 3.0")
	void unifiedTeacherExercisesAndCustomAddRemoveQuestionsWork() throws Exception {
		// 1. Tạo đề chuẩn HSK 3.0 từ mẫu (40 câu)
		CreateHsk30ExamFromTemplateRequest hsk30Req = new CreateHsk30ExamFromTemplateRequest(
				1, "Đề chuẩn HSK 1 (3.0) Linh hoạt", null, 40, BigDecimal.valueOf(120), false
		);
		MvcResult createdRes = mockMvc.perform(post(HSK30_URL + "/from-template")
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(hsk30Req)))
				.andExpect(status().isCreated())
				.andReturn();
		JsonNode createdNode = objectMapper.readTree(createdRes.getResponse().getContentAsString());
		long hsk30Id = createdNode.get("id").asLong();

		// 2. Tạo bài tập thường (DRAFT) qua /api/exercises
		String regularExerciseJson = """
				{
				  "title": "Bài tập thường Hợp nhất",
				  "status": "DRAFT",
				  "questions": []
				}
				""";
		mockMvc.perform(post("/api/exercises")
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(regularExerciseJson))
				.andExpect(status().isCreated());

		// 3. Kiểm tra /api/exercises/my trả về thống nhất cả Bài tập thường lẫn Đề chuẩn HSK 3.0 của Giáo viên
		mockMvc.perform(get("/api/exercises/my")
						.header("Authorization", "Bearer " + teacher1Token))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(2)));

		// 4. Tự do THÊM 1 câu mới (questionId = null) vào Phần 1 Nghe và XÓA 2 câu ở Phần 2 Nghe -> tổng 39 câu, 195 điểm
		JsonNode part1 = createdNode.get("sections").get(0).get("parts").get(0);
		JsonNode part2 = createdNode.get("sections").get(0).get("parts").get(1);

		List<UpdateHsk30QuestionRequest> part1UpdatedQs = new ArrayList<>();
		for (JsonNode q : part1.get("questions")) {
			part1UpdatedQs.add(new UpdateHsk30QuestionRequest(
					q.get("questionId").asLong(), "Nội dung cũ", null, null, "A", null, BigDecimal.valueOf(5),
					List.of(
							new UpdateHsk30OptionRequest(null, "A", "A", "/img/a.png"),
							new UpdateHsk30OptionRequest(null, "B", "B", "/img/b.png"),
							new UpdateHsk30OptionRequest(null, "C", "C", "/img/c.png")
					)
			));
		}
		// Thêm 1 câu nâng cao mới (questionId = null)
		part1UpdatedQs.add(new UpdateHsk30QuestionRequest(
				null, "Câu nâng cao mới thêm", "Xīn tímù", "/uploads/extra.mp3", "B", "Giải thích", BigDecimal.valueOf(5),
				List.of(
						new UpdateHsk30OptionRequest(null, "A", "A", "/img/a2.png"),
						new UpdateHsk30OptionRequest(null, "B", "B", "/img/b2.png"),
						new UpdateHsk30OptionRequest(null, "C", "C", "/img/c2.png")
				)
		));

		// Phần 2 giữ lại 3/5 câu (xóa 2 câu cuối)
		List<UpdateHsk30QuestionRequest> part2TrimmedQs = new ArrayList<>();
		for (int i = 0; i < 3; i++) {
			JsonNode q = part2.get("questions").get(i);
			part2TrimmedQs.add(new UpdateHsk30QuestionRequest(
					q.get("questionId").asLong(), "Câu nghe phần 2", null, null, "A", null, BigDecimal.valueOf(5),
					List.of(
							new UpdateHsk30OptionRequest(null, "A", "Đáp án A", null),
							new UpdateHsk30OptionRequest(null, "B", "Đáp án B", null),
							new UpdateHsk30OptionRequest(null, "C", "Đáp án C", null)
					)
			));
		}

		UpdateHsk30ExamRequest flexUpdate = new UpdateHsk30ExamRequest(
				"Đề HSK 1 tùy biến (39 câu)",
				"Đã thêm 1 câu phần 1 và giảm 2 câu phần 2",
				40,
				BigDecimal.valueOf(120),
				ExerciseStatus.DRAFT,
				List.of(
						new UpdateHsk30PartRequest(part1.get("groupId").asLong(), part1.get("title").asText(), part1.get("instruction").asText(), null, null, part1UpdatedQs),
						new UpdateHsk30PartRequest(part2.get("groupId").asLong(), part2.get("title").asText(), part2.get("instruction").asText(), null, null, part2TrimmedQs)
				)
		);

		mockMvc.perform(put(HSK30_URL + "/" + hsk30Id)
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(flexUpdate)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.totalQuestions", is(39)))
				.andExpect(jsonPath("$.totalPoints", is(195.0)))
				.andExpect(jsonPath("$.sections[0].parts[0].questions", hasSize(6)))
				.andExpect(jsonPath("$.sections[0].parts[1].questions", hasSize(3)));
	}

	@Test
	@DisplayName("Khởi tạo khung đề trống HSK 2 (3 kỹ năng, 10 phần, 60 câu, 300đ) -> Xuất bản -> Chấm Viết tự động (đa đáp án & chuẩn hóa dấu câu)")
	void fullHsk2TemplateLifecycle_withWritingAutoGradingAndAssignment() throws Exception {
		// 1. Khởi tạo khung đề trống HSK 2 (tự lấy mặc định 60 phút, 300 điểm, đạt 180)
		CreateHsk30ExamFromTemplateRequest createReq = new CreateHsk30ExamFromTemplateRequest(
				2,
				"Đề thi thử HSK 2 - Chuẩn 3.0",
				null,
				null,
				null,
				false
		);

		MvcResult createdRes = mockMvc.perform(post(HSK30_URL + "/from-template")
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(createReq)))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.status", is("DRAFT")))
				.andExpect(jsonPath("$.hskLevel", is(2)))
				.andExpect(jsonPath("$.timeLimitMinutes", is(60)))
				.andExpect(jsonPath("$.totalPoints", is(300.0)))
				.andExpect(jsonPath("$.passingScore", is(180.0)))
				.andExpect(jsonPath("$.totalQuestions", is(60)))
				.andExpect(jsonPath("$.sections", hasSize(3)))
				.andExpect(jsonPath("$.sections[0].parts", hasSize(4)))
				.andExpect(jsonPath("$.sections[1].parts", hasSize(4)))
				.andExpect(jsonPath("$.sections[2].parts", hasSize(2)))
				.andExpect(jsonPath("$.sections[2].parts[0].formatCode", is("WRITE_HANZI_FILL")))
				.andExpect(jsonPath("$.sections[2].parts[1].formatCode", is("WRITE_HANZI_CONTEXT")))
				.andReturn();

		JsonNode examJson = objectMapper.readTree(createdRes.getResponse().getContentAsString());
		long examId = examJson.get("id").asLong();

		// 2. Không thể xuất bản READY khi câu Viết chưa có đáp án chữ Hán
		UpdateHsk30ExamRequest incompletePublishReq = new UpdateHsk30ExamRequest(
				"Đề thi thử HSK 2 - Chuẩn 3.0",
				"Thiếu nội dung",
				60,
				BigDecimal.valueOf(180),
				ExerciseStatus.READY,
				List.of()
		);
		mockMvc.perform(put(HSK30_URL + "/" + examId)
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(incompletePublishReq)))
				.andExpect(status().isBadRequest());

		// 3. Điền đủ 60 câu (Nghe 25 câu x 4đ, Đọc 25 câu x 4đ, Viết 10 câu x 10đ)
		// Phần Viết 1 cố ý bỏ trống Pinyin để xác minh Pinyin hoàn toàn tùy chọn;
		// Phần Viết 2 cấu hình đa đáp án "茶|绿茶".
		List<UpdateHsk30PartRequest> partUpdates = new ArrayList<>();
		List<Hsk30StudentAnswerDto> studentAnswers = new ArrayList<>();

		for (JsonNode section : examJson.get("sections")) {
			for (JsonNode part : section.get("parts")) {
				long groupId = part.get("groupId").asLong();
				String formatCode = part.get("formatCode").asText();
				boolean isWriting = formatCode.startsWith("WRITE_");

				List<Hsk30SharedOptionItem> sharedOptions = null;
				if (part.has("sharedOptions") && part.get("sharedOptions").isArray() && !part.get("sharedOptions").isEmpty()) {
					sharedOptions = new ArrayList<>();
					for (JsonNode sOpt : part.get("sharedOptions")) {
						String key = sOpt.get("key").asText();
						sharedOptions.add(new Hsk30SharedOptionItem(
								key,
								formatCode.contains("IMAGE") ? "/uploads/hsk2_" + key + ".png" : null,
								formatCode.contains("IMAGE") ? null : "Nội dung " + key,
								"pīnyīn " + key,
								"Mô tả " + key
						));
					}
				}

				List<UpdateHsk30QuestionRequest> qUpdates = new ArrayList<>();
				int idxInPart = 0;
				for (JsonNode qNode : part.get("questions")) {
					long qId = qNode.get("questionId").asLong();
					int qNum = qNode.get("questionNumber").asInt();

					if (isWriting) {
						boolean isPart2 = "WRITE_HANZI_CONTEXT".equals(formatCode);
						String content = isPart2
								? "你想喝（　　　）还是喝咖啡？"
								: "儿子，（　　　）完手再吃苹果吧。";
						// Phần 1 để pinyin = null (không gợi ý vẫn hợp lệ)
						String pinyin = isPart2 ? "Nǐ xiǎng hē ( ______ ) háishi hē kāfēi?" : null;
						String correctText = isPart2 ? "茶|绿茶" : "洗";
						qUpdates.add(new UpdateHsk30QuestionRequest(
								qId,
								content,
								pinyin,
								null,
								null,
								"Giải thích viết câu " + qNum,
								BigDecimal.valueOf(10.00),
								List.of(),
								correctText,
								null
						));

						// Học sinh làm đúng 9/10 câu Viết:
						// - Câu 51-54: gõ kèm khoảng trắng & dấu chấm Trung Quốc " 洗。 " -> vẫn khớp đúng
						// - Câu 55: gõ sai "错" -> 0 điểm
						// - Câu 56: gõ đáp án phụ hợp lệ "绿茶" -> khớp đúng
						// - Câu 57-60: gõ "茶" -> khớp đúng
						String typedAnswer;
						if (qNum == 55) {
							typedAnswer = "错";
						} else if (qNum < 55) {
							typedAnswer = " 洗。 ";
						} else if (qNum == 56) {
							typedAnswer = "绿茶";
						} else {
							typedAnswer = "茶";
						}
						studentAnswers.add(new Hsk30StudentAnswerDto(qId, null, null, typedAnswer));
					} else {
						String correctKey = formatCode.contains("MATCH") || "READ_WORD_BANK".equals(formatCode)
								? String.valueOf((char) ('A' + (idxInPart % 6)))
								: "A";

						List<UpdateHsk30OptionRequest> optUpdates = null;
						if (qNode.has("options") && qNode.get("options").isArray() && !qNode.get("options").isEmpty()) {
							optUpdates = new ArrayList<>();
							for (JsonNode optNode : qNode.get("options")) {
								String lbl = optNode.get("label").asText();
								optUpdates.add(new UpdateHsk30OptionRequest(
										optNode.get("id").asLong(),
										lbl,
										"LISTEN_IMAGE_3".equals(formatCode) ? lbl : "Đáp án " + lbl + " câu " + qNum,
										"LISTEN_IMAGE_3".equals(formatCode) ? "/uploads/hsk2_q" + qNum + "_" + lbl + ".png" : null
								));
							}
						}

						qUpdates.add(new UpdateHsk30QuestionRequest(
								qId,
								"Nội dung HSK 2 câu " + qNum,
								"pīnyīn " + qNum,
								formatCode.startsWith("LISTEN") ? "/uploads/hsk2_audio_" + qNum + ".mp3" : null,
								correctKey,
								"Giải thích câu " + qNum,
								BigDecimal.valueOf(4.00),
								optUpdates
						));
						studentAnswers.add(new Hsk30StudentAnswerDto(qId, null, correctKey));
					}
					idxInPart++;
				}

				partUpdates.add(new UpdateHsk30PartRequest(
						groupId,
						part.get("title").asText(),
						part.get("instruction").asText(),
						sharedOptions,
						"READ_COMPREHENSION".equals(formatCode) ? "Đoạn văn ngắn HSK 2" : null,
						qUpdates
				));
			}
		}

		UpdateHsk30ExamRequest publishReq = new UpdateHsk30ExamRequest(
				"Đề thi thử HSK 2 - Hoàn chỉnh",
				"Đủ 60 câu Nghe Đọc Viết",
				60,
				BigDecimal.valueOf(180),
				ExerciseStatus.READY,
				partUpdates
		);

		mockMvc.perform(put(HSK30_URL + "/" + examId)
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(publishReq)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.status", is("READY")))
				.andExpect(jsonPath("$.totalPoints", is(300.0)))
				.andExpect(jsonPath("$.totalQuestions", is(60)))
				.andExpect(jsonPath("$.sections[2].parts[1].questions[0].correctText", is("茶")))
				.andExpect(jsonPath("$.sections[2].parts[1].questions[0].acceptedAnswers", hasSize(2)));

		// 4. Giao đề HSK 2 vào lớp học
		UserEntity teacher1User = userRepository.findByEmailIgnoreCase("tpl_teacher1@test.com").orElseThrow();
		UserEntity student1User = userRepository.findByEmailIgnoreCase("tpl_student1@test.com").orElseThrow();
		ClassEntity classroom = classRepository.save(ClassEntity.create(teacher1User, "Lớp HSK 2A", "Lớp test HSK 2", "CLS201"));
		classMemberRepository.save(ClassMemberEntity.create(classroom, student1User));

		AssignExerciseRequest assignReq = new AssignExerciseRequest(
				examId,
				classroom.getId(),
				null,
				Instant.now().plus(3, ChronoUnit.DAYS)
		);
		MvcResult assignRes = mockMvc.perform(post("/api/assignments")
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(assignReq)))
				.andExpect(status().isCreated())
				.andReturn();
		long assignmentId = objectMapper.readTree(assignRes.getResponse().getContentAsString()).get("id").asLong();

		// 5. Học sinh gọi /take -> xác minh chống lộ đáp án câu Viết
		mockMvc.perform(get(HSK30_URL + "/" + examId + "/take")
						.header("Authorization", "Bearer " + studentToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.sections[2].parts[1].questions[0].correctText", nullValue()))
				.andExpect(jsonPath("$.sections[2].parts[1].questions[0].acceptedAnswers", nullValue()));

		// 6. Học sinh nộp bài kèm assignmentId -> 100 Nghe + 100 Đọc + 90 Viết = 290/300 (PASS)
		MvcResult submitRes = mockMvc.perform(post(HSK30_URL + "/" + examId + "/submit")
						.header("Authorization", "Bearer " + studentToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(new Hsk30SubmitExamRequest(studentAnswers, 1800, assignmentId))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.hskLevel", is(2)))
				.andExpect(jsonPath("$.totalScore", is(290.0)))
				.andExpect(jsonPath("$.maxScore", is(300.0)))
				.andExpect(jsonPath("$.passingScore", is(180.0)))
				.andExpect(jsonPath("$.listeningScore", is(100.0)))
				.andExpect(jsonPath("$.readingScore", is(100.0)))
				.andExpect(jsonPath("$.writingScore", is(90.0)))
				.andExpect(jsonPath("$.totalCorrect", is(59)))
				.andExpect(jsonPath("$.totalQuestions", is(60)))
				.andExpect(jsonPath("$.passed", is(true)))
				.andExpect(jsonPath("$.sections[2].skillType", is("WRITING")))
				.andExpect(jsonPath("$.sections[2].score", is(90.0)))
				.andExpect(jsonPath("$.sections[2].parts[1].questions[0].textAnswer", is("绿茶")))
				.andExpect(jsonPath("$.sections[2].parts[1].questions[0].correctText", is("茶")))
				.andExpect(jsonPath("$.sections[2].parts[1].questions[0].correct", is(true)))
				.andExpect(jsonPath("$.attemptId", notNullValue()))
				.andReturn();

		long submissionId = objectMapper.readTree(submitRes.getResponse().getContentAsString()).get("attemptId").asLong();

		// 7. Giáo viên xem chi tiết bài nộp lớp học -> đủ 3 phần phân tích Nghe/Đọc/Viết
		mockMvc.perform(get("/api/assignments/submissions/" + submissionId)
						.header("Authorization", "Bearer " + teacher1Token))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.score", is(290.0)))
				.andExpect(jsonPath("$.sectionResults", hasSize(3)));
	}

	@Test
	@DisplayName("Chấm Hybrid 2 tầng HSK 2: Tầng 1 exact 0ms, Tầng 2 AI chấm ngữ cảnh (nhận 水, từ chối 苹果), tôn trọng tắt AI")
	void hsk2HybridAiContextualGrading_acceptsValidContextAndRespectsStrictToggle() throws Exception {
		// 1. Tạo đề HSK 2 mẫu trống
		CreateHsk30ExamFromTemplateRequest createReq = new CreateHsk30ExamFromTemplateRequest(
				2, "Đề HSK 2 AI Ngữ Cảnh", null, 60, BigDecimal.valueOf(180), false
		);
		MvcResult createdRes = mockMvc.perform(post(HSK30_URL + "/from-template")
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(createReq)))
				.andExpect(status().isCreated())
				.andReturn();
		JsonNode examJson = objectMapper.readTree(createdRes.getResponse().getContentAsString());
		long examId = examJson.get("id").asLong();

		// 2. Điền đủ 60 câu, trong đó:
		// - Câu 51 (Viết P1, aiFlexibleGrading = FALSE): nghiêm ngặt exact-match ("洗"), HS điền "擦" -> KHÔNG gửi AI
		// - Câu 56 (Viết P2, aiFlexibleGrading = TRUE): ngữ cảnh mở ("茶"), HS điền "水" -> AI chấp nhận
		// - Câu 57 (Viết P2, aiFlexibleGrading = TRUE): ngữ cảnh mở ("茶"), HS điền "苹果" -> AI từ chối kèm nhận xét
		// - Câu 58 (Viết P2, aiFlexibleGrading = TRUE): ngữ cảnh mở ("茶"), HS điền đúng "茶" -> khớp Tầng 1, KHÔNG gửi AI
		List<UpdateHsk30PartRequest> partUpdates = new ArrayList<>();
		List<Hsk30StudentAnswerDto> studentAnswers = new ArrayList<>();
		Map<Integer, Long> questionIdByNumber = new LinkedHashMap<>();

		for (JsonNode section : examJson.get("sections")) {
			for (JsonNode part : section.get("parts")) {
				long groupId = part.get("groupId").asLong();
				String formatCode = part.get("formatCode").asText();
				boolean isWriting = formatCode.startsWith("WRITE_");
				List<UpdateHsk30QuestionRequest> qUpdates = new ArrayList<>();
				int idxInPart = 0;

				for (JsonNode qNode : part.get("questions")) {
					long qId = qNode.get("questionId").asLong();
					int qNum = qNode.get("questionNumber").asInt();
					questionIdByNumber.put(qNum, qId);

					if (isWriting) {
						boolean strictOnly = (qNum == 51);
						String content = qNum >= 56
								? "你想喝（　　　）还是喝咖啡？"
								: "儿子，（xǐ）完手再吃苹果吧。";
						String pinyin = qNum >= 56 ? "Nǐ xiǎng hē ( ______ ) háishi hē kāfēi?" : null;
						String refAnswer = qNum >= 56 ? "茶" : "洗";
						qUpdates.add(new UpdateHsk30QuestionRequest(
								qId, content, pinyin, null, null, null, BigDecimal.valueOf(10.00),
								List.of(), refAnswer, null, !strictOnly
						));

						String typed;
						if (qNum == 51) typed = "擦";
						else if (qNum == 56) typed = "水";
						else if (qNum == 57) typed = "苹果";
						else typed = refAnswer;

						studentAnswers.add(new Hsk30StudentAnswerDto(qId, null, null, typed));
					} else {
						String correctKey = formatCode.contains("MATCH") || "READ_WORD_BANK".equals(formatCode)
								? String.valueOf((char) ('A' + (idxInPart % 6)))
								: "A";
						List<UpdateHsk30OptionRequest> optUpdates = null;
						if (qNode.has("options") && qNode.get("options").isArray() && !qNode.get("options").isEmpty()) {
							optUpdates = new ArrayList<>();
							for (JsonNode optNode : qNode.get("options")) {
								String lbl = optNode.get("label").asText();
								optUpdates.add(new UpdateHsk30OptionRequest(
										optNode.get("id").asLong(), lbl, "Đáp án " + lbl, null
								));
							}
						}
						qUpdates.add(new UpdateHsk30QuestionRequest(
								qId, "Nội dung câu " + qNum, null,
								formatCode.startsWith("LISTEN") ? "/uploads/a_" + qNum + ".mp3" : null,
								correctKey, null, BigDecimal.valueOf(4.00), optUpdates
						));
						studentAnswers.add(new Hsk30StudentAnswerDto(qId, null, correctKey));
					}
					idxInPart++;
				}
				partUpdates.add(new UpdateHsk30PartRequest(
						groupId, part.get("title").asText(), part.get("instruction").asText(), null, null, qUpdates
				));
			}
		}

		UpdateHsk30ExamRequest publishReq = new UpdateHsk30ExamRequest(
				"Đề HSK 2 AI Ngữ Cảnh", "Test hybrid grading", 60, BigDecimal.valueOf(180), ExerciseStatus.READY, partUpdates
		);
		mockMvc.perform(put(HSK30_URL + "/" + examId)
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(publishReq)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.sections[2].parts[0].questions[0].aiFlexibleGrading", is(false)))
				.andExpect(jsonPath("$.sections[2].parts[1].questions[0].aiFlexibleGrading", is(true)));

		long q56Id = questionIdByNumber.get(56);
		long q57Id = questionIdByNumber.get(57);

		// 3. Mock AI Grader: xác minh CHỈ nhận đúng 2 câu (56 & 57), không gọi cho câu 51 (tắt AI) hay câu 58 (khớp Tầng 1)
		when(writingAiGrader.gradeBatch(anyList())).thenAnswer(invocation -> {
			@SuppressWarnings("unchecked")
			List<WritingGradingCandidate> batch = (List<WritingGradingCandidate>) invocation.getArgument(0);
			Set<Long> sentIds = batch.stream().map(WritingGradingCandidate::questionId).collect(Collectors.toSet());
			assertEquals(Set.of(q56Id, q57Id), sentIds);
			assertTrue(batch.stream().anyMatch(c -> c.questionId().equals(q56Id) && "水".equals(c.studentAnswer())));
			return Map.of(
					q56Id, new WritingAiVerdict(true, "Từ '水' đúng ngữ pháp và hợp ngữ cảnh lựa chọn đồ uống."),
					q57Id, new WritingAiVerdict(false, "'苹果' (táo) không đi kèm với động từ '喝' (uống).")
			);
		});

		// 4. Giáo viên (chủ đề) nộp bài thử nghiệm -> 100 Nghe + 100 Đọc + 80 Viết (8/10 câu đúng: 56 được AI cứu, 51 & 57 sai)
		mockMvc.perform(post(HSK30_URL + "/" + examId + "/submit")
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(new Hsk30SubmitExamRequest(studentAnswers, 1200))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.listeningScore", is(100.0)))
				.andExpect(jsonPath("$.readingScore", is(100.0)))
				.andExpect(jsonPath("$.writingScore", is(80.0)))
				.andExpect(jsonPath("$.totalScore", is(280.0)))
				.andExpect(jsonPath("$.passed", is(true)))
				// Câu 51 (tắt AI -> sai theo EXACT, không có aiFeedback)
				.andExpect(jsonPath("$.sections[2].parts[0].questions[0].correct", is(false)))
				.andExpect(jsonPath("$.sections[2].parts[0].questions[0].gradedBy", is("EXACT")))
				.andExpect(jsonPath("$.sections[2].parts[0].questions[0].aiFeedback", nullValue()))
				// Câu 56 (AI chấp nhận '水')
				.andExpect(jsonPath("$.sections[2].parts[1].questions[0].correct", is(true)))
				.andExpect(jsonPath("$.sections[2].parts[1].questions[0].earnedPoints", is(10.0)))
				.andExpect(jsonPath("$.sections[2].parts[1].questions[0].gradedBy", is("AI_CONTEXT")))
				.andExpect(jsonPath("$.sections[2].parts[1].questions[0].aiFeedback", is("Từ '水' đúng ngữ pháp và hợp ngữ cảnh lựa chọn đồ uống.")))
				// Câu 57 (AI từ chối '苹果' kèm nhận xét)
				.andExpect(jsonPath("$.sections[2].parts[1].questions[1].correct", is(false)))
				.andExpect(jsonPath("$.sections[2].parts[1].questions[1].earnedPoints", is(0)))
				.andExpect(jsonPath("$.sections[2].parts[1].questions[1].gradedBy", is("AI_CONTEXT")))
				.andExpect(jsonPath("$.sections[2].parts[1].questions[1].aiFeedback", is("'苹果' (táo) không đi kèm với động từ '喝' (uống).")))
				// Câu 58 (khớp Tầng 1 -> EXACT, không gọi AI)
				.andExpect(jsonPath("$.sections[2].parts[1].questions[2].correct", is(true)))
				.andExpect(jsonPath("$.sections[2].parts[1].questions[2].gradedBy", is("EXACT")))
				.andExpect(jsonPath("$.sections[2].parts[1].questions[2].aiFeedback", nullValue()));
	}

	@Test
	@DisplayName("Phân loại 3 mức độ khó (BASIC / STANDARD / ADVANCED): mặc định STANDARD, tạo/cập nhật và lọc theo difficultyLevel")
	void examDifficultyLevel_supportsDefaultCreateUpdateAndFiltering() throws Exception {
		// 1. Tạo đề không truyền difficultyLevel -> mặc định STANDARD
		CreateHsk30ExamFromTemplateRequest defaultReq = new CreateHsk30ExamFromTemplateRequest(
				2, "Đề HSK 2 Mặc Định", null, 60, BigDecimal.valueOf(180), false, null
		);
		mockMvc.perform(post(HSK30_URL + "/from-template")
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(defaultReq)))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.difficultyLevel", is("STANDARD")));

		// 2. Tạo đề mức Cơ bản (BASIC)
		CreateHsk30ExamFromTemplateRequest basicReq = new CreateHsk30ExamFromTemplateRequest(
				2, "Đề HSK 2 Cơ Bản", null, 60, BigDecimal.valueOf(180), false, ExamDifficultyLevel.BASIC
		);
		MvcResult basicRes = mockMvc.perform(post(HSK30_URL + "/from-template")
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(basicReq)))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.difficultyLevel", is("BASIC")))
				.andReturn();
		long basicExamId = objectMapper.readTree(basicRes.getResponse().getContentAsString()).get("id").asLong();

		// 3. Tạo đề mức Nâng cao (ADVANCED)
		CreateHsk30ExamFromTemplateRequest advReq = new CreateHsk30ExamFromTemplateRequest(
				2, "Đề HSK 2 Nâng Cao", null, 60, BigDecimal.valueOf(180), false, ExamDifficultyLevel.ADVANCED
		);
		mockMvc.perform(post(HSK30_URL + "/from-template")
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(advReq)))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.difficultyLevel", is("ADVANCED")));

		// 4. Lọc theo difficultyLevel trên GET /api/hsk30/exams
		mockMvc.perform(get(HSK30_URL)
						.param("hskLevel", "2")
						.param("includeDrafts", "true")
						.header("Authorization", "Bearer " + teacher1Token))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(3)));

		mockMvc.perform(get(HSK30_URL)
						.param("hskLevel", "2")
						.param("includeDrafts", "true")
						.param("difficultyLevel", "BASIC")
						.header("Authorization", "Bearer " + teacher1Token))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(1)))
				.andExpect(jsonPath("$[0].id", is((int) basicExamId)))
				.andExpect(jsonPath("$[0].difficultyLevel", is("BASIC")));

		mockMvc.perform(get(HSK30_URL)
						.param("hskLevel", "2")
						.param("includeDrafts", "true")
						.param("difficultyLevel", "ADVANCED")
						.header("Authorization", "Bearer " + teacher1Token))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(1)))
				.andExpect(jsonPath("$[0].title", is("Đề HSK 2 Nâng Cao")));

		// 5. Cập nhật độ khó đề BASIC -> ADVANCED qua PUT /api/hsk30/exams/{id}
		UpdateHsk30ExamRequest upgradeReq = new UpdateHsk30ExamRequest(
				"Đề HSK 2 Đã Nâng Cấp",
				"Đã tăng độ khó",
				60,
				BigDecimal.valueOf(180),
				ExerciseStatus.DRAFT,
				null,
				ExamDifficultyLevel.ADVANCED
		);
		mockMvc.perform(put(HSK30_URL + "/" + basicExamId)
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(upgradeReq)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.difficultyLevel", is("ADVANCED")));

		// Kiểm tra lại bộ lọc sau cập nhật
		mockMvc.perform(get(HSK30_URL)
						.param("hskLevel", "2")
						.param("includeDrafts", "true")
						.param("difficultyLevel", "BASIC")
						.header("Authorization", "Bearer " + teacher1Token))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(0)));

		mockMvc.perform(get(HSK30_URL)
						.param("hskLevel", "2")
						.param("includeDrafts", "true")
						.param("difficultyLevel", "ADVANCED")
						.header("Authorization", "Bearer " + teacher1Token))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(2)));

		// 6. Xác minh GET /api/exercises/my trả về trường difficultyLevel
		mockMvc.perform(get("/api/exercises/my")
						.header("Authorization", "Bearer " + teacher1Token))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(3)))
				.andExpect(jsonPath("$[0].difficultyLevel", notNullValue()));
	}

	@Test
	@DisplayName("Toàn trình HSK 3 (3.0 Phase 1 - Chỉ Thi viết 70 câu): khởi tạo 70 câu / 300.00đ (11 phần), xuất bản, chấm điểm thành phần AI cho Viết P2 Đặt câu")
	void hsk3TemplateLifecycle_creates70QuestionsAndSupportsPartialCreditSentenceGrading() throws Exception {
		// 1. Kiểm tra GET /templates có đủ HSK 1, HSK 2, HSK 3 và HSK 4
		mockMvc.perform(get(HSK30_URL + "/templates")
						.header("Authorization", "Bearer " + teacher1Token))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(4)))
				.andExpect(jsonPath("$[2].hskLevel", is(3)))
				.andExpect(jsonPath("$[2].totalQuestions", is(85)))
				.andExpect(jsonPath("$[2].timeLimitMinutes", is(98)))
				.andExpect(jsonPath("$[2].totalPoints", is(400.0)))
				.andExpect(jsonPath("$[2].passingScore", is(180.0)))
				.andExpect(jsonPath("$[3].hskLevel", is(4)))
				.andExpect(jsonPath("$[3].totalQuestions", is(75)))
				.andExpect(jsonPath("$[3].timeLimitMinutes", is(105)))
				.andExpect(jsonPath("$[3].totalPoints", is(400.0)));

		// 2. Khởi tạo khung đề trống HSK 3 Chỉ Thi viết (includeSpeaking = false -> 70 câu / 73 phút / 300đ)
		CreateHsk30ExamFromTemplateRequest createReq = new CreateHsk30ExamFromTemplateRequest(
				3, "Đề thi thử HSK 3 - Chuẩn 3.0", null, 73, BigDecimal.valueOf(180), false, ExamDifficultyLevel.STANDARD, false
		);
		MvcResult createdRes = mockMvc.perform(post(HSK30_URL + "/from-template")
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(createReq)))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.hskLevel", is(3)))
				.andExpect(jsonPath("$.difficultyLevel", is("STANDARD")))
				.andExpect(jsonPath("$.totalQuestions", is(70)))
				.andExpect(jsonPath("$.totalPoints", is(300.0)))
				.andExpect(jsonPath("$.sections", hasSize(3)))
				.andExpect(jsonPath("$.sections[0].parts", hasSize(4)))
				.andExpect(jsonPath("$.sections[1].parts", hasSize(5)))
				.andExpect(jsonPath("$.sections[2].parts", hasSize(2)))
				.andExpect(jsonPath("$.sections[2].parts[1].formatCode", is("WRITE_SENTENCE_MAKE")))
				.andReturn();

		JsonNode examJson = objectMapper.readTree(createdRes.getResponse().getContentAsString());
		long examId = examJson.get("id").asLong();

		// 3. Hoàn thiện 70 câu và xuất bản READY
		List<UpdateHsk30PartRequest> partUpdates = new ArrayList<>();
		List<Hsk30StudentAnswerDto> studentAnswers = new ArrayList<>();
		Map<Integer, Long> qIdByNum = new LinkedHashMap<>();

		for (JsonNode section : examJson.get("sections")) {
			for (JsonNode part : section.get("parts")) {
				long groupId = part.get("groupId").asLong();
				String formatCode = part.get("formatCode").asText();
				boolean isWriting = formatCode.startsWith("WRITE_");
				boolean isSentence = "WRITE_SENTENCE_MAKE".equals(formatCode);
				List<UpdateHsk30QuestionRequest> qUpdates = new ArrayList<>();
				int idxInPart = 0;

				for (JsonNode qNode : part.get("questions")) {
					long qId = qNode.get("questionId").asLong();
					int qNum = qNode.get("questionNumber").asInt();
					BigDecimal pts = BigDecimal.valueOf(qNode.get("points").asDouble());
					qIdByNum.put(qNum, qId);

					if (isWriting) {
						String content = isSentence ? "决定" : "咱们一会儿（dǎ）车回家吧。";
						String sampleAns = isSentence ? "我决定明天去北京旅游。" : "打";
						qUpdates.add(new UpdateHsk30QuestionRequest(
								qId, content, null, null, null, null, pts,
								List.of(), sampleAns, null, true
						));
						String typed;
						if (qNum == 66) typed = "他决定明年去中国学习汉语"; // AI chấm 0.75 (7.50đ)
						else if (qNum == 67) typed = "我决定去学校明天"; // AI chấm 0.40 (4.00đ)
						else if (qNum == 68) typed = "今天天气很好"; // AI chấm 0.0 (0đ)
						else typed = sampleAns; // Exact match 10.00đ
						studentAnswers.add(new Hsk30StudentAnswerDto(qId, null, null, typed));
					} else {
						String correctKey = formatCode.contains("MATCH") || "READ_WORD_BANK".equals(formatCode)
								? String.valueOf((char) ('A' + (idxInPart % 6)))
								: "A";
						List<UpdateHsk30OptionRequest> optUpdates = null;
						if (qNode.has("options") && qNode.get("options").isArray() && !qNode.get("options").isEmpty()) {
							optUpdates = new ArrayList<>();
							for (JsonNode optNode : qNode.get("options")) {
								String lbl = optNode.get("label").asText();
								optUpdates.add(new UpdateHsk30OptionRequest(
										optNode.get("id").asLong(), lbl, "Đáp án " + lbl, null
								));
							}
						}
						qUpdates.add(new UpdateHsk30QuestionRequest(
								qId, "Nội dung câu " + qNum, null,
								formatCode.startsWith("LISTEN") ? "/uploads/hsk3_" + qNum + ".mp3" : null,
								correctKey, null, pts, optUpdates
						));
						studentAnswers.add(new Hsk30StudentAnswerDto(qId, null, correctKey));
					}
					idxInPart++;
				}
				partUpdates.add(new UpdateHsk30PartRequest(
						groupId, part.get("title").asText(), part.get("instruction").asText(), null, null, qUpdates
				));
			}
		}

		UpdateHsk30ExamRequest publishReq = new UpdateHsk30ExamRequest(
				"Đề thi thử HSK 3 - Chuẩn 3.0", "HSK 3 Phase 1", 73, BigDecimal.valueOf(180),
				ExerciseStatus.READY, partUpdates, ExamDifficultyLevel.STANDARD
		);
		mockMvc.perform(put(HSK30_URL + "/" + examId)
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(publishReq)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.status", is("READY")))
				.andExpect(jsonPath("$.totalPoints", is(300.0)));

		// 4. Mock AI trả điểm thành phần cho câu 66 (0.75 -> 7.50đ), câu 67 (0.40 -> 4.00đ), câu 68 (0.0 -> 0đ)
		long q66Id = qIdByNum.get(66);
		long q67Id = qIdByNum.get(67);
		long q68Id = qIdByNum.get(68);
		when(writingAiGrader.gradeBatch(anyList())).thenAnswer(inv -> Map.of(
				q66Id, WritingAiVerdict.partial(0.75, "Dùng đúng từ 决定 và rõ ý, chỉ thiếu dấu chấm cuối câu."),
				q67Id, WritingAiVerdict.partial(0.40, "Có dùng từ 决定 nhưng vị trí trạng ngữ thời gian 明天 đặt sai chỗ."),
				q68Id, WritingAiVerdict.partial(0.0, "Câu chưa sử dụng từ cho sẵn 决定.")
		));

		// 5. Nộp bài -> Nghe 100.0 + Đọc 100.0 + Viết 81.5 (50 + 7.5 + 4.0 + 0 + 20) = 281.5 PASS
		mockMvc.perform(post(HSK30_URL + "/" + examId + "/submit")
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(new Hsk30SubmitExamRequest(studentAnswers, 2500))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.hskLevel", is(3)))
				.andExpect(jsonPath("$.listeningScore", is(100.0)))
				.andExpect(jsonPath("$.readingScore", is(100.0)))
				.andExpect(jsonPath("$.writingScore", is(81.5)))
				.andExpect(jsonPath("$.totalScore", is(281.5)))
				.andExpect(jsonPath("$.maxScore", is(300.0)))
				.andExpect(jsonPath("$.passed", is(true)))
				// Câu 66: điểm thành phần 7.50đ, accepted=true
				.andExpect(jsonPath("$.sections[2].parts[1].questions[0].correct", is(true)))
				.andExpect(jsonPath("$.sections[2].parts[1].questions[0].earnedPoints", is(7.5)))
				.andExpect(jsonPath("$.sections[2].parts[1].questions[0].gradedBy", is("AI_CONTEXT")))
				// Câu 67: điểm thành phần 4.00đ, accepted=false nhưng vẫn cộng 4.00đ vào tổng điểm
				.andExpect(jsonPath("$.sections[2].parts[1].questions[1].correct", is(false)))
				.andExpect(jsonPath("$.sections[2].parts[1].questions[1].earnedPoints", is(4.0)))
				// Câu 68: 0đ
				.andExpect(jsonPath("$.sections[2].parts[1].questions[2].correct", is(false)))
				.andExpect(jsonPath("$.sections[2].parts[1].questions[2].earnedPoints", is(0)));
	}

	@Test
	@DisplayName("Toàn trình HSK 3 Đầy đủ 4 kỹ năng (85 câu · Bài Nói 15 câu): /speaking-transcribe không lưu file, chặn giả mạo HMAC và xét Đạt tách bạch 180/300 + 60/100")
	void hsk3Full4SkillExam_speakingTranscribeHmacVerificationAndSplitScoring() throws Exception {
		// 1. Khởi tạo đề HSK 3 mặc định 4 kỹ năng (includeSpeaking = true -> 4 phần, 14 nhóm, 85 câu, 98 phút, 400đ)
		CreateHsk30ExamFromTemplateRequest createReq = new CreateHsk30ExamFromTemplateRequest(
				3, "Đề thi thử HSK 3 Đầy đủ 4 kỹ năng", "Nghe Đọc Viết Nói chuẩn 3.0", 98, BigDecimal.valueOf(180), false, ExamDifficultyLevel.STANDARD, true
		);
		MvcResult createdRes = mockMvc.perform(post(HSK30_URL + "/from-template")
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(createReq)))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.hskLevel", is(3)))
				.andExpect(jsonPath("$.totalQuestions", is(85)))
				.andExpect(jsonPath("$.timeLimitMinutes", is(98)))
				.andExpect(jsonPath("$.totalPoints", is(400.0)))
				.andExpect(jsonPath("$.sections", hasSize(4)))
				.andExpect(jsonPath("$.sections[3].name", is("口语 - Bài Nói cấp 3")))
				.andExpect(jsonPath("$.sections[3].parts", hasSize(3)))
				.andExpect(jsonPath("$.sections[3].parts[0].formatCode", is("SPEAK_REPEAT")))
				.andExpect(jsonPath("$.sections[3].parts[1].formatCode", is("SPEAK_PICTURE_DESC")))
				.andExpect(jsonPath("$.sections[3].parts[2].formatCode", is("SPEAK_OPEN_RESPONSE")))
				.andReturn();

		JsonNode examJson = objectMapper.readTree(createdRes.getResponse().getContentAsString());
		long examId = examJson.get("id").asLong();

		// 2. Điền đầy đủ 85 câu (gồm 15 câu Bài Nói Q71-85) và xuất bản READY
		List<UpdateHsk30PartRequest> partUpdates = new ArrayList<>();
		List<Hsk30StudentAnswerDto> baseAnswers = new ArrayList<>();
		Map<Integer, Long> qIdByNum = new LinkedHashMap<>();

		for (JsonNode section : examJson.get("sections")) {
			for (JsonNode part : section.get("parts")) {
				long groupId = part.get("groupId").asLong();
				String formatCode = part.get("formatCode").asText();
				boolean isWriting = formatCode.startsWith("WRITE_");
				boolean isSpeaking = formatCode.startsWith("SPEAK_");
				List<UpdateHsk30QuestionRequest> qUpdates = new ArrayList<>();
				int idxInPart = 0;

				for (JsonNode qNode : part.get("questions")) {
					long qId = qNode.get("questionId").asLong();
					int qNum = qNode.get("questionNumber").asInt();
					BigDecimal pts = BigDecimal.valueOf(qNode.get("points").asDouble());
					qIdByNum.put(qNum, qId);

					if (isSpeaking) {
						if ("SPEAK_REPEAT".equals(formatCode)) {
							String sentence = "今天天气非常好。";
							qUpdates.add(new UpdateHsk30QuestionRequest(
									qId, sentence, "Jīntiān tiānqì fēicháng hǎo.", "/uploads/speak_" + qNum + ".mp3",
									null, "Nhắc lại rõ thanh điệu", pts, List.of(), sentence, null, true,
									null, 0, 10
							));
						} else if ("SPEAK_PICTURE_DESC".equals(formatCode)) {
							qUpdates.add(new UpdateHsk30QuestionRequest(
									qId, "请用中文描述图片中的场景。", null, null,
									null, "Nêu nhân vật và hành động", pts, List.of(),
									"两个朋友在咖啡馆聊天。", List.of("两个朋友在咖啡馆聊天。", "他们在喝咖啡。"), true,
									"/uploads/pic_" + qNum + ".jpg", 10, 15
							));
						} else {
							qUpdates.add(new UpdateHsk30QuestionRequest(
									qId, "你周末一般喜欢做什么？为什么？", null, null,
									null, "Nêu ít nhất 2 hoạt động và lý do", pts, List.of(),
									"我周末喜欢和朋友去公园跑步，因为运动对身体很好。", null, true,
									null, 30, 90
							));
						}
					} else if (isWriting) {
						boolean isSentence = "WRITE_SENTENCE_MAKE".equals(formatCode);
						String content = isSentence ? "决定" : "咱们一会儿（dǎ）车回家吧。";
						String sampleAns = isSentence ? "我决定明天去北京旅游。" : "打";
						qUpdates.add(new UpdateHsk30QuestionRequest(
								qId, content, null, null, null, null, pts,
								List.of(), sampleAns, null, true
						));
						baseAnswers.add(new Hsk30StudentAnswerDto(qId, null, null, sampleAns));
					} else {
						String correctKey = formatCode.contains("MATCH") || "READ_WORD_BANK".equals(formatCode)
								? String.valueOf((char) ('A' + (idxInPart % 6)))
								: "A";
						List<UpdateHsk30OptionRequest> optUpdates = null;
						if (qNode.has("options") && qNode.get("options").isArray() && !qNode.get("options").isEmpty()) {
							optUpdates = new ArrayList<>();
							for (JsonNode optNode : qNode.get("options")) {
								String lbl = optNode.get("label").asText();
								optUpdates.add(new UpdateHsk30OptionRequest(
										optNode.get("id").asLong(), lbl, "Đáp án " + lbl, null
								));
							}
						}
						qUpdates.add(new UpdateHsk30QuestionRequest(
								qId, "Nội dung câu " + qNum, null,
								formatCode.startsWith("LISTEN") ? "/uploads/hsk3_" + qNum + ".mp3" : null,
								correctKey, null, pts, optUpdates
						));
						baseAnswers.add(new Hsk30StudentAnswerDto(qId, null, correctKey));
					}
					idxInPart++;
				}
				partUpdates.add(new UpdateHsk30PartRequest(
						groupId, part.get("title").asText(), part.get("instruction").asText(), null, null, qUpdates
				));
			}
		}

		UpdateHsk30ExamRequest publishReq = new UpdateHsk30ExamRequest(
				"Đề thi thử HSK 3 Đầy đủ 4 kỹ năng", "Nghe Đọc Viết Nói chuẩn 3.0", 98, BigDecimal.valueOf(180),
				ExerciseStatus.READY, partUpdates, ExamDifficultyLevel.STANDARD
		);
		mockMvc.perform(put(HSK30_URL + "/" + examId)
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(publishReq)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.status", is("READY")))
				.andExpect(jsonPath("$.totalPoints", is(400.0)));

		// 3. Kiểm tra GET /take: ẩn đáp án mẫu & ẩn text mẫu câu SPEAK_REPEAT khi đã có audio, nhưng vẫn giữ imageUrl & timer
		mockMvc.perform(get(HSK30_URL + "/" + examId + "/take")
						.header("Authorization", "Bearer " + teacher1Token))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.sections[3].parts[0].questions[0].correctText", nullValue()))
				.andExpect(jsonPath("$.sections[3].parts[0].questions[0].content", is("")))
				.andExpect(jsonPath("$.sections[3].parts[0].questions[0].speakSeconds", is(10)))
				.andExpect(jsonPath("$.sections[3].parts[1].questions[0].imageUrl", is("/uploads/pic_79.jpg")))
				.andExpect(jsonPath("$.sections[3].parts[1].questions[0].prepSeconds", is(10)))
				.andExpect(jsonPath("$.sections[3].parts[1].questions[0].speakSeconds", is(15)))
				.andExpect(jsonPath("$.sections[3].parts[2].questions[0].content", is("你周末一般喜欢做什么？为什么？")))
				.andExpect(jsonPath("$.sections[3].parts[2].questions[0].prepSeconds", is(30)))
				.andExpect(jsonPath("$.sections[3].parts[2].questions[0].speakSeconds", is(90)));

		// 4. Gọi POST /speaking-transcribe cho các câu Bài Nói để lấy transcript + điểm âm học + verificationToken hợp lệ
		List<Hsk30StudentAnswerDto> allAnswers = new ArrayList<>(baseAnswers);
		byte[] fakeWebmBytes = "RIFF-FAKE-WEBM-AUDIO-BYTES-FOR-SPEAKING-TEST-1234567890".getBytes(StandardCharsets.UTF_8);

		// Câu 71, 73..78 (7 câu SPEAK_REPEAT hợp lệ — chừa Câu 72 để kiểm thử giả mạo HMAC!)
		for (int qNum : List.of(71, 73, 74, 75, 76, 77, 78)) {
			long qId = qIdByNum.get(qNum);
			JsonNode tr = callSpeakingTranscribe(examId, qId, fakeWebmBytes, "今天天气非常好。");
			allAnswers.add(toVerifiedSpeakingAnswer(qId, tr));
		}

		// Câu 72: cố tình gửi điểm giả 100.0 kèm verificationToken sai để kiểm tra chống gian lận HMAC
		long q72Id = qIdByNum.get(72);
		allAnswers.add(new Hsk30StudentAnswerDto(
				q72Id, null, null, "今天天气非常好。",
				"今天天气非常好。", 100.0, 100.0, 100.0, 100.0, "Fake", "tampered-signature"
		));

		// Câu 79..83 (5 câu SPEAK_PICTURE_DESC) & Câu 84..85 (2 câu SPEAK_OPEN_RESPONSE)
		Map<Long, SpeakingAiVerdict> mockedSpeakingVerdicts = new LinkedHashMap<>();
		for (int qNum = 79; qNum <= 83; qNum++) {
			long qId = qIdByNum.get(qNum);
			JsonNode tr = callSpeakingTranscribe(examId, qId, fakeWebmBytes, "两个朋友在咖啡馆一边喝咖啡一边聊天。");
			allAnswers.add(toVerifiedSpeakingAnswer(qId, tr));
			mockedSpeakingVerdicts.put(qId, new SpeakingAiVerdict(85.0, "Mô tả tranh tự nhiên, đúng hành động."));
		}
		for (int qNum = 84; qNum <= 85; qNum++) {
			long qId = qIdByNum.get(qNum);
			JsonNode tr = callSpeakingTranscribe(examId, qId, fakeWebmBytes, "我周末经常和朋友去公园跑步，因为运动让身体更健康，心情也很好。");
			allAnswers.add(toVerifiedSpeakingAnswer(qId, tr));
			mockedSpeakingVerdicts.put(qId, new SpeakingAiVerdict(90.0, "Trả lời mạch lạc, triển khai đủ ý và lý do."));
		}

		when(speakingAiGrader.gradeBatch(anyList())).thenReturn(mockedSpeakingVerdicts);

		// 5. Nộp bài 85 câu -> xác minh Thi viết 300/300 (PASS), Bài Nói >= 60/100 (PASS), và Câu 72 bị chặn UNVERIFIED_SPEAKING (0đ)
		MvcResult submitRes = mockMvc.perform(post(HSK30_URL + "/" + examId + "/submit")
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(new Hsk30SubmitExamRequest(allAnswers, 4200))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.hskLevel", is(3)))
				.andExpect(jsonPath("$.listeningScore", is(100.0)))
				.andExpect(jsonPath("$.readingScore", is(100.0)))
				.andExpect(jsonPath("$.writingScore", is(100.0)))
				.andExpect(jsonPath("$.writtenTotalScore", is(300.0)))
				.andExpect(jsonPath("$.writtenPassed", is(true)))
				.andExpect(jsonPath("$.speakingMaxScore", is(100.0)))
				.andExpect(jsonPath("$.speakingPassingScore", is(60.0)))
				.andExpect(jsonPath("$.speakingPassed", is(true)))
				.andExpect(jsonPath("$.passed", is(true)))
				// Câu 71 hợp lệ -> AI_SPEAKING & có đủ điểm âm học
				.andExpect(jsonPath("$.sections[3].parts[0].questions[0].gradedBy", is("AI_SPEAKING")))
				.andExpect(jsonPath("$.sections[3].parts[0].questions[0].pronunciationScore", notNullValue()))
				.andExpect(jsonPath("$.sections[3].parts[0].questions[0].accuracyScore", notNullValue()))
				// Câu 72 giả mạo token -> UNVERIFIED_SPEAKING & 0đ
				.andExpect(jsonPath("$.sections[3].parts[0].questions[1].gradedBy", is("UNVERIFIED_SPEAKING")))
				.andExpect(jsonPath("$.sections[3].parts[0].questions[1].correct", is(false)))
				.andExpect(jsonPath("$.sections[3].parts[0].questions[1].earnedPoints", is(0)))
				// Câu 79 Nhìn tranh mô tả -> AI_SPEAKING + feedback từ AI Rubric
				.andExpect(jsonPath("$.sections[3].parts[1].questions[0].gradedBy", is("AI_SPEAKING")))
				.andExpect(jsonPath("$.sections[3].parts[1].questions[0].aiFeedback", is("Mô tả tranh tự nhiên, đúng hành động.")))
				// Câu 84 Trả lời mở -> AI_SPEAKING + feedback từ AI Rubric
				.andExpect(jsonPath("$.sections[3].parts[2].questions[0].gradedBy", is("AI_SPEAKING")))
				.andExpect(jsonPath("$.sections[3].parts[2].questions[0].aiFeedback", is("Trả lời mạch lạc, triển khai đủ ý và lý do.")))
				.andReturn();

		JsonNode submitJson = objectMapper.readTree(submitRes.getResponse().getContentAsString());
		double speakingScore = submitJson.get("speakingScore").asDouble();
		assertTrue(speakingScore >= 60.0 && speakingScore <= 95.0,
				"Expected speakingScore between 60.0 and 95.0 (Q72 tampered=0đ), got " + speakingScore);
	}

	@Test
	@DisplayName("Toàn trình HSK 4 (3.0): 75 câu 4 kỹ năng (4 đáp án A-D, Chọn câu điền đoạn, Nhìn tranh đặt câu, Đoạn văn ≥ 80 chữ, Nghe kể lại SPEAK_RETELL) + bản 70 câu chỉ Thi viết")
	void hsk4Full4SkillExam_75Questions4OptionsPictureWritingEssayAndRetellSpeaking() throws Exception {
		// 1. Xác minh tạo bản HSK 4 Chỉ Thi viết (includeSpeaking = false -> 70 câu / 85 phút / 300.00đ)
		CreateHsk30ExamFromTemplateRequest writtenOnlyReq = new CreateHsk30ExamFromTemplateRequest(
				4, "Đề HSK 4 Chỉ Thi viết", null, 85, BigDecimal.valueOf(180), false, ExamDifficultyLevel.STANDARD, false
		);
		mockMvc.perform(post(HSK30_URL + "/from-template")
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(writtenOnlyReq)))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.hskLevel", is(4)))
				.andExpect(jsonPath("$.totalQuestions", is(70)))
				.andExpect(jsonPath("$.timeLimitMinutes", is(85)))
				.andExpect(jsonPath("$.totalPoints", is(300.0)))
				.andExpect(jsonPath("$.sections", hasSize(3)));

		// 2. Tạo bản HSK 4 Đầy đủ 4 kỹ năng (includeSpeaking = true -> 75 câu / 105 phút / 400.00đ)
		CreateHsk30ExamFromTemplateRequest fullReq = new CreateHsk30ExamFromTemplateRequest(
				4, "Đề thi thử HSK 4 Đầy đủ 4 kỹ năng", "Chuẩn HSK 4 bản 3.0", 105, BigDecimal.valueOf(180), false, ExamDifficultyLevel.STANDARD, true
		);
		MvcResult createdRes = mockMvc.perform(post(HSK30_URL + "/from-template")
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(fullReq)))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.hskLevel", is(4)))
				.andExpect(jsonPath("$.totalQuestions", is(75)))
				.andExpect(jsonPath("$.timeLimitMinutes", is(105)))
				.andExpect(jsonPath("$.totalPoints", is(400.0)))
				.andExpect(jsonPath("$.sections", hasSize(4)))
				.andExpect(jsonPath("$.sections[0].parts[0].formatCode", is("LISTEN_MCQ_4")))
				.andExpect(jsonPath("$.sections[0].parts[0].questions[0].options", hasSize(4)))
				.andExpect(jsonPath("$.sections[1].parts[3].formatCode", is("READ_SENTENCE_INSERT")))
				.andExpect(jsonPath("$.sections[2].parts[0].formatCode", is("WRITE_PICTURE_SENTENCE")))
				.andExpect(jsonPath("$.sections[2].parts[1].formatCode", is("WRITE_SHORT_ESSAY")))
				.andExpect(jsonPath("$.sections[2].parts[1].questions[0].minChars", is(80)))
				.andExpect(jsonPath("$.sections[3].parts[0].formatCode", is("SPEAK_RETELL")))
				.andReturn();

		JsonNode examJson = objectMapper.readTree(createdRes.getResponse().getContentAsString());
		long examId = examJson.get("id").asLong();

		// 3. Điền đầy đủ 75 câu và xuất bản READY
		List<UpdateHsk30PartRequest> partUpdates = new ArrayList<>();
		List<Hsk30StudentAnswerDto> baseAnswers = new ArrayList<>();
		Map<Integer, Long> qIdByNum = new LinkedHashMap<>();

		for (JsonNode section : examJson.get("sections")) {
			for (JsonNode part : section.get("parts")) {
				long groupId = part.get("groupId").asLong();
				String formatCode = part.get("formatCode").asText();
				boolean isWriting = formatCode.startsWith("WRITE_");
				boolean isSpeaking = formatCode.startsWith("SPEAK_");
				List<UpdateHsk30QuestionRequest> qUpdates = new ArrayList<>();
				int idxInPart = 0;

				for (JsonNode qNode : part.get("questions")) {
					long qId = qNode.get("questionId").asLong();
					int qNum = qNode.get("questionNumber").asInt();
					BigDecimal pts = BigDecimal.valueOf(qNode.get("points").asDouble());
					qIdByNum.put(qNum, qId);

					if (isSpeaking) {
						if ("SPEAK_RETELL".equals(formatCode)) {
							String script = "王经理本来今天下午要开会，但是因为航班延误，所以会议改到明天上午九点举行。";
							qUpdates.add(new UpdateHsk30QuestionRequest(
									qId, script, null, "/uploads/hsk4_retell_" + qNum + ".mp3",
									null, "Kể lại đầy đủ nhân vật, lý do và thời gian mới", pts, List.of(),
									script, null, true, null, 15, 60, null
							));
						} else if ("SPEAK_PICTURE_DESC".equals(formatCode)) {
							qUpdates.add(new UpdateHsk30QuestionRequest(
									qId, "请根据图片内容进行2分钟的看图说话。", null, null,
									null, "Nêu bối cảnh, diễn biến và cảm xúc", pts, List.of(),
									"一家人正在周末一起准备晚饭，气氛非常温馨。", null, true,
									"/uploads/hsk4_speak_73.jpg", 60, 120, null
							));
						} else {
							qUpdates.add(new UpdateHsk30QuestionRequest(
									qId, "如果给你七天假，你打算怎么安排？", null, null,
									null, "Trình bày kế hoạch cụ thể và lý do", pts, List.of(),
									"如果我有七天假，我会先在家休息两天，然后和朋友去南方旅游。", null, true,
									null, 60, 120, null
							));
						}
					} else if ("WRITE_PICTURE_SENTENCE".equals(formatCode)) {
						String sample = "虽然下雨了，他仍然坚持跑步。";
						qUpdates.add(new UpdateHsk30QuestionRequest(
								qId, "坚持", "jiānchí", null, null, "Dùng đúng từ 坚持 mô tả tranh", pts,
								List.of(), sample, null, true, "/uploads/hsk4_pic_" + qNum + ".jpg", null, null, null
						));
						String typed = (qNum == 65) ? "他每天早上都坚持去公园跑步锻炼。" : sample;
						baseAnswers.add(new Hsk30StudentAnswerDto(qId, null, null, typed));
					} else if ("WRITE_SHORT_ESSAY".equals(formatCode)) {
						qUpdates.add(new UpdateHsk30QuestionRequest(
								qId, "请以“一次难忘的旅行”为题，写一段不少于80字的短文。", null, null, null,
								"Đảm bảo tối thiểu 80 chữ Hán", pts, List.of(),
								"去年夏天我和朋友一起去桂林旅行，风景优美，令人难忘。", null, true,
								null, null, null, 80
						));
						String essayAns = "去年夏天，我和两位好朋友一起去桂林旅行，那真是一次非常难忘的经历。出发前我们认真做好了计划，先坐高铁到达桂林，然后乘船欣赏了美丽的山水风景。虽然路上有一天下了大雨，大家有点儿累，但是我们一边聊天一边拍照，非常开心。通过这次旅行，我不仅放松了心情，而且更加珍惜和朋友在一起的时光。";
						baseAnswers.add(new Hsk30StudentAnswerDto(qId, null, null, essayAns));
					} else {
						String correctKey = "READ_WORD_BANK".equals(formatCode)
								? String.valueOf((char) ('A' + (idxInPart % 6)))
								: "D";
						List<UpdateHsk30OptionRequest> optUpdates = null;
						if (qNode.has("options") && qNode.get("options").isArray() && !qNode.get("options").isEmpty()) {
							optUpdates = new ArrayList<>();
							for (JsonNode optNode : qNode.get("options")) {
								String lbl = optNode.get("label").asText();
								optUpdates.add(new UpdateHsk30OptionRequest(
										optNode.get("id").asLong(), lbl, "Phương án " + lbl + " câu " + qNum, null
								));
							}
						}
						qUpdates.add(new UpdateHsk30QuestionRequest(
								qId, "Nội dung HSK 4 câu " + qNum, null,
								formatCode.startsWith("LISTEN") ? "/uploads/hsk4_" + qNum + ".mp3" : null,
								correctKey, null, pts, optUpdates
						));
						baseAnswers.add(new Hsk30StudentAnswerDto(qId, null, correctKey));
					}
					idxInPart++;
				}
				String passage = "READ_SENTENCE_INSERT".equals(formatCode)
						? "如今越来越多的人喜欢在网购前看评价。【58】其实，合理的评价能够帮助消费者节省很多时间。"
						: null;
				partUpdates.add(new UpdateHsk30PartRequest(
						groupId, part.get("title").asText(), part.get("instruction").asText(), null, passage, qUpdates
				));
			}
		}

		UpdateHsk30ExamRequest publishReq = new UpdateHsk30ExamRequest(
				"Đề thi thử HSK 4 Đầy đủ 4 kỹ năng", "Chuẩn HSK 4 bản 3.0", 105, BigDecimal.valueOf(180),
				ExerciseStatus.READY, partUpdates, ExamDifficultyLevel.STANDARD
		);
		mockMvc.perform(put(HSK30_URL + "/" + examId)
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(publishReq)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.status", is("READY")))
				.andExpect(jsonPath("$.totalPoints", is(400.0)));

		// 4. Kiểm tra GET /take: ẩn kịch bản SPEAK_RETELL, hiện imageUrl câu 65 & minChars=80 câu 70
		mockMvc.perform(get(HSK30_URL + "/" + examId + "/take")
						.header("Authorization", "Bearer " + teacher1Token))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.sections[2].parts[0].questions[0].imageUrl", is("/uploads/hsk4_pic_65.jpg")))
				.andExpect(jsonPath("$.sections[2].parts[1].questions[0].minChars", is(80)))
				.andExpect(jsonPath("$.sections[3].parts[0].questions[0].content", is("")))
				.andExpect(jsonPath("$.sections[3].parts[0].questions[0].prepSeconds", is(15)))
				.andExpect(jsonPath("$.sections[3].parts[0].questions[0].speakSeconds", is(60)));

		// 5. Gọi /speaking-transcribe cho Q71–75 (kiểm tra cả duration 118.5s của HSK 4)
		List<Hsk30StudentAnswerDto> allAnswers = new ArrayList<>(baseAnswers);
		byte[] fakeWebm = "RIFF-HSK4-SPEAKING-AUDIO-BYTES-1234567890".getBytes(StandardCharsets.UTF_8);
		Map<Long, SpeakingAiVerdict> speakingVerdicts = new LinkedHashMap<>();
		for (int qNum = 71; qNum <= 75; qNum++) {
			long qId = qIdByNum.get(qNum);
			String dur = qNum == 73 ? "118.5" : "45.0";
			MockMultipartFile audioFile = new MockMultipartFile(
					"audio", "hsk4_s_" + qNum + ".webm", "audio/webm", fakeWebm
			);
			MvcResult trRes = mockMvc.perform(multipart(HSK30_URL + "/" + examId + "/speaking-transcribe")
							.file(audioFile)
							.param("questionId", String.valueOf(qId))
							.param("durationSeconds", dur)
							.param("clientRecognizedText", "王经理因为航班延误，所以把会议改到了明天上午九点举行。")
							.header("Authorization", "Bearer " + teacher1Token))
					.andExpect(status().isOk())
					.andReturn();
			JsonNode tr = objectMapper.readTree(trRes.getResponse().getContentAsString());
			allAnswers.add(toVerifiedSpeakingAnswer(qId, tr));
			speakingVerdicts.put(qId, new SpeakingAiVerdict(85.0, "Trình bày đầy đủ ý chính, diễn đạt trôi chảy."));
		}

		// 6. Mock AI Viết cho Câu 65 (0.80 -> 8.00đ) và Câu 70 Đoạn văn (0.85 -> 42.50đ)
		long q65Id = qIdByNum.get(65);
		long q70Id = qIdByNum.get(70);
		when(writingAiGrader.gradeBatch(anyList())).thenReturn(Map.of(
				q65Id, WritingAiVerdict.partial(0.80, "Dùng đúng từ 坚持 và phù hợp tranh."),
				q70Id, WritingAiVerdict.partial(0.85, "Đạt đủ số chữ Hán (≥ 80 chữ), bố cục rõ ràng, dùng câu phức tự nhiên.")
		));
		when(speakingAiGrader.gradeBatch(anyList())).thenReturn(speakingVerdicts);

		// 7. Nộp bài 75 câu -> Nghe 100.0 + Đọc 100.0 + Viết 90.5 (8 + 40 + 42.5) = 290.5 PASS & Nói >= 60 PASS
		mockMvc.perform(post(HSK30_URL + "/" + examId + "/submit")
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(new Hsk30SubmitExamRequest(allAnswers, 5100))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.hskLevel", is(4)))
				.andExpect(jsonPath("$.listeningScore", is(100.0)))
				.andExpect(jsonPath("$.readingScore", is(100.0)))
				.andExpect(jsonPath("$.writingScore", is(90.5)))
				.andExpect(jsonPath("$.writtenTotalScore", is(290.5)))
				.andExpect(jsonPath("$.writtenPassed", is(true)))
				.andExpect(jsonPath("$.speakingMaxScore", is(100.0)))
				.andExpect(jsonPath("$.speakingPassingScore", is(60.0)))
				.andExpect(jsonPath("$.speakingPassed", is(true)))
				.andExpect(jsonPath("$.passed", is(true)))
				.andExpect(jsonPath("$.sections[2].parts[0].questions[0].earnedPoints", is(8.0)))
				.andExpect(jsonPath("$.sections[2].parts[1].questions[0].earnedPoints", is(42.5)))
				.andExpect(jsonPath("$.sections[3].parts[0].questions[0].gradedBy", is("AI_SPEAKING")));
	}

	private JsonNode callSpeakingTranscribe(long examId, long questionId, byte[] audioBytes, String clientText) throws Exception {
		MockMultipartFile audioFile = new MockMultipartFile(
				"audio", "speaking_" + questionId + ".webm", "audio/webm", audioBytes
		);
		MvcResult res = mockMvc.perform(multipart(HSK30_URL + "/" + examId + "/speaking-transcribe")
						.file(audioFile)
						.param("questionId", String.valueOf(questionId))
						.param("durationSeconds", "6.5")
						.param("clientRecognizedText", clientText)
						.header("Authorization", "Bearer " + teacher1Token))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.questionId", is((int) questionId)))
				.andExpect(jsonPath("$.transcript", notNullValue()))
				.andExpect(jsonPath("$.verificationToken", notNullValue()))
				.andReturn();
		return objectMapper.readTree(res.getResponse().getContentAsString());
	}

	private Hsk30StudentAnswerDto toVerifiedSpeakingAnswer(long questionId, JsonNode tr) {
		return new Hsk30StudentAnswerDto(
				questionId,
				null,
				null,
				tr.get("transcript").asText(),
				tr.get("transcript").asText(),
				tr.get("overallScore").asDouble(),
				tr.get("accuracyScore").asDouble(),
				tr.get("fluencyScore").asDouble(),
				tr.get("completenessScore").asDouble(),
				tr.hasNonNull("feedback") ? tr.get("feedback").asText() : null,
				tr.get("verificationToken").asText()
		);
	}
}
