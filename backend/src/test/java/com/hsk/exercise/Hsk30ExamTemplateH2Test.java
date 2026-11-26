package com.hsk.exercise;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.notNullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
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
import com.hsk.common.audit.AuditLogRepository;
import com.hsk.exercise.domain.ExerciseStatus;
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
import com.hsk.question.repository.QuestionOptionRepository;
import com.hsk.question.repository.QuestionRepository;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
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

	private String teacher1Token;
	private String teacher2Token;
	private String studentToken;

	@BeforeEach
	void setUp() throws Exception {
		tearDown();
		teacher1Token = registerAndLogin("Giáo viên 1", "tpl_teacher1@test.com", true);
		teacher2Token = registerAndLogin("Giáo viên 2", "tpl_teacher2@test.com", true);
		studentToken = registerAndLogin("Học sinh 1", "tpl_student1@test.com", false);
	}

	@AfterEach
	void tearDown() {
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
		// 1. Lấy danh sách khung mẫu HSK
		mockMvc.perform(get(HSK30_URL + "/templates")
						.header("Authorization", "Bearer " + teacher1Token))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(1)))
				.andExpect(jsonPath("$[0].hskLevel", is(1)))
				.andExpect(jsonPath("$[0].totalQuestions", is(40)))
				.andExpect(jsonPath("$[0].sections", hasSize(2)));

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

		// 7. Học sinh thấy đề READY, vào phòng thi thấy imageUrl của đáp án Nghe Phần 1, và nộp bài đạt 200/200
		mockMvc.perform(get(HSK30_URL + "/" + examId + "/take")
						.header("Authorization", "Bearer " + studentToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.sections[0].parts[0].questions[0].audioUrl", is("/uploads/audio_q1.mp3")))
				.andExpect(jsonPath("$.sections[0].parts[0].questions[0].options[0].imageUrl", is("/uploads/part1_q1_A.png")));

		mockMvc.perform(post(HSK30_URL + "/" + examId + "/submit")
						.header("Authorization", "Bearer " + studentToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(new Hsk30SubmitExamRequest(perfectAnswers, 900))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.totalScore", is(200.0)))
				.andExpect(jsonPath("$.listeningScore", is(100.0)))
				.andExpect(jsonPath("$.readingScore", is(100.0)))
				.andExpect(jsonPath("$.passed", is(true)));

		// 8. Kiểm tra phân quyền: Học sinh & Giáo viên 2 không được sửa hoặc xóa đề của Giáo viên 1
		mockMvc.perform(delete(HSK30_URL + "/" + examId)
						.header("Authorization", "Bearer " + studentToken))
				.andExpect(status().isForbidden());

		mockMvc.perform(delete(HSK30_URL + "/" + examId)
						.header("Authorization", "Bearer " + teacher2Token))
				.andExpect(status().isForbidden());

		// 9. Giáo viên 1 xóa đề thành công
		mockMvc.perform(delete(HSK30_URL + "/" + examId)
						.header("Authorization", "Bearer " + teacher1Token))
				.andExpect(status().isNoContent());

		assertEquals(0, exerciseRepository.count());
	}

	@Test
	@DisplayName("Tách bạch dữ liệu: Đề HSK 3.0 không xuất hiện ở danh sách Đề tự do (/api/exercises/mock-exams) hay Bài tập thường (/api/exercises), và ngược lại")
	void hsk30CustomMockAndRegularExercisesAreIsolated() throws Exception {
		// 1. Tạo đề chuẩn HSK 3.0
		CreateHsk30ExamFromTemplateRequest hsk30Req = new CreateHsk30ExamFromTemplateRequest(
				1, "Đề chuẩn HSK 1 (3.0) Isolation Test", null, 40, BigDecimal.valueOf(120), false
		);
		mockMvc.perform(post(HSK30_URL + "/from-template")
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(hsk30Req)))
				.andExpect(status().isCreated());

		// 2. Tạo đề tự do (DRAFT) qua /api/exercises/mock-exams
		String customMockJson = """
				{
				  "title": "Đề tự do HSK 1 Isolation Test",
				  "hskLevel": 1,
				  "timeLimitMinutes": 30,
				  "status": "DRAFT",
				  "sections": []
				}
				""";
		mockMvc.perform(post("/api/exercises/mock-exams")
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(customMockJson))
				.andExpect(status().isCreated());

		// 3. Tạo bài tập thường (DRAFT) qua /api/exercises
		String regularExerciseJson = """
				{
				  "title": "Bài tập thường Isolation Test",
				  "status": "DRAFT",
				  "questions": []
				}
				""";
		mockMvc.perform(post("/api/exercises")
						.header("Authorization", "Bearer " + teacher1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(regularExerciseJson))
				.andExpect(status().isCreated());

		// 4. Kiểm tra từng endpoint chỉ trả đúng 1 loại tương ứng
		mockMvc.perform(get(HSK30_URL)
						.param("hskLevel", "1")
						.param("includeDrafts", "true")
						.header("Authorization", "Bearer " + teacher1Token))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(1)))
				.andExpect(jsonPath("$[0].title", is("Đề chuẩn HSK 1 (3.0) Isolation Test")));

		mockMvc.perform(get("/api/exercises/mock-exams")
						.header("Authorization", "Bearer " + teacher1Token))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(1)))
				.andExpect(jsonPath("$[0].title", is("Đề tự do HSK 1 Isolation Test")));

		mockMvc.perform(get("/api/exercises/my")
						.header("Authorization", "Bearer " + teacher1Token))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(1)))
				.andExpect(jsonPath("$[0].title", is("Bài tập thường Isolation Test")));
	}
}
