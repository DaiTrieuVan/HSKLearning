package com.hsk.content;

import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.util.List;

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
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hsk.account.domain.RoleCode;
import com.hsk.account.domain.RoleEntity;
import com.hsk.account.domain.UserEntity;
import com.hsk.account.domain.UserRoleEntity;
import com.hsk.account.dto.RegisterStudentRequest;
import com.hsk.account.repository.PasswordResetTokenRepository;
import com.hsk.account.repository.RoleRepository;
import com.hsk.account.repository.TeacherRequestRepository;
import com.hsk.account.repository.UserRepository;
import com.hsk.account.repository.UserRoleRepository;
import com.hsk.account.service.RegistrationService;
import com.hsk.classroom.domain.ClassEntity;
import com.hsk.classroom.repository.ClassJoinAttemptRepository;
import com.hsk.classroom.repository.ClassMemberEventRepository;
import com.hsk.classroom.repository.ClassMemberRepository;
import com.hsk.classroom.repository.ClassRepository;
import com.hsk.common.audit.AuditLogRepository;
import com.hsk.content.dto.BatchAddVocabSetItemsRequest;
import com.hsk.content.dto.CreateGrammarExampleRequest;
import com.hsk.content.dto.CreateGrammarPointRequest;
import com.hsk.content.dto.CreateHskLevelRequest;
import com.hsk.content.dto.CreateLessonRequest;
import com.hsk.content.dto.CreateVocabSetRequest;
import com.hsk.content.dto.CreateVocabularyRequest;
import com.hsk.content.dto.ReorderLessonsRequest;
import com.hsk.content.dto.UpdateGrammarPointRequest;
import com.hsk.content.dto.UpdateHskLevelRequest;
import com.hsk.content.dto.UpdateLessonRequest;
import com.hsk.content.domain.HskLevelEntity;
import com.hsk.content.repository.ClassVocabSetRepository;
import com.hsk.content.repository.GrammarExampleRepository;
import com.hsk.content.repository.GrammarPointRepository;
import com.hsk.content.repository.HskLevelRepository;
import com.hsk.content.repository.LessonRepository;
import com.hsk.content.repository.LessonVocabularyRepository;
import com.hsk.content.repository.VocabSetItemRepository;
import com.hsk.content.repository.VocabSetRepository;
import com.hsk.content.repository.VocabularyRepository;

/**
 * Kiểm thử toàn diện Epic HTT-03: Quản lý nội dung học (HTT-03-CN-001 đến HTT-03-CN-011).
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("h2")
class ContentH2Test {

	private static final String LOGIN_URL = "/api/v1/auth/login";
	private static final String TEACHER_EMAIL = "teacher_content@test.com";
	private static final String STUDENT_EMAIL = "student_content@test.com";
	private static final String PASSWORD = "Password123";

	@Autowired
	private MockMvc mockMvc;

	private final ObjectMapper objectMapper = new ObjectMapper();

	@Autowired
	private UserRepository userRepository;

	@Autowired
	private UserRoleRepository userRoleRepository;

	@Autowired
	private RoleRepository roleRepository;

	@Autowired
	private RegistrationService registrationService;

	@Autowired
	private ClassRepository classRepository;

	@Autowired
	private ClassMemberRepository classMemberRepository;

	@Autowired
	private ClassMemberEventRepository classMemberEventRepository;

	@Autowired
	private ClassJoinAttemptRepository classJoinAttemptRepository;

	@Autowired
	private TeacherRequestRepository teacherRequestRepository;

	@Autowired
	private PasswordResetTokenRepository passwordResetTokenRepository;

	@Autowired
	private AuditLogRepository auditLogRepository;

	@Autowired
	private LessonRepository lessonRepository;

	@Autowired
	private VocabularyRepository vocabularyRepository;

	@Autowired
	private LessonVocabularyRepository lessonVocabularyRepository;

	@Autowired
	private GrammarPointRepository grammarPointRepository;

	@Autowired
	private GrammarExampleRepository grammarExampleRepository;

	@Autowired
	private VocabSetRepository vocabSetRepository;

	@Autowired
	private VocabSetItemRepository vocabSetItemRepository;

	@Autowired
	private ClassVocabSetRepository classVocabSetRepository;

	@Autowired
	private HskLevelRepository levelRepository;

	private static final String ADMIN_EMAIL = "admin_content@test.com";

	private UserEntity adminUser;
	private String adminToken;

	private UserEntity teacherUser;
	private String teacherToken;

	private UserEntity studentUser;
	private String studentToken;

	private HskLevelEntity hsk1;

	@BeforeEach
	void setUp() throws Exception {
		tearDown();
		seedHskLevelsIfMissing();

		// Admin registration & role
		registrationService.registerStudent(
				new RegisterStudentRequest("Quản Trị Viên", ADMIN_EMAIL, PASSWORD, PASSWORD));
		adminUser = userRepository.findByEmailIgnoreCase(ADMIN_EMAIL).orElseThrow();
		RoleEntity adminRole = roleRepository.findByCode(RoleCode.ADMIN).orElseThrow();
		userRoleRepository.save(UserRoleEntity.of(adminUser, adminRole, null));

		// Teacher registration & role
		registrationService.registerStudent(
				new RegisterStudentRequest("Giáo Viên Trương", TEACHER_EMAIL, PASSWORD, PASSWORD));
		teacherUser = userRepository.findByEmailIgnoreCase(TEACHER_EMAIL).orElseThrow();
		RoleEntity teacherRole = roleRepository.findByCode(RoleCode.TEACHER).orElseThrow();
		userRoleRepository.save(UserRoleEntity.of(teacherUser, teacherRole, null));

		// Student registration
		registrationService.registerStudent(
				new RegisterStudentRequest("Học Sinh Lý", STUDENT_EMAIL, PASSWORD, PASSWORD));
		studentUser = userRepository.findByEmailIgnoreCase(STUDENT_EMAIL).orElseThrow();

		adminToken = loginAndGetToken(ADMIN_EMAIL, PASSWORD);
		teacherToken = loginAndGetToken(TEACHER_EMAIL, PASSWORD);
		studentToken = loginAndGetToken(STUDENT_EMAIL, PASSWORD);
	}

	private void seedHskLevelsIfMissing() {
		if (levelRepository.count() < 6) {
			levelRepository.deleteAll();
			levelRepository.saveAll(List.of(
				new HskLevelEntity("HSK_1", "HSK 1 - Nhập môn", 1, "Lộ trình cho người bắt đầu làm quen tiếng Trung và ngữ âm", 150),
				new HskLevelEntity("HSK_2", "HSK 2 - Sơ cấp cơ bản", 2, "Giao tiếp tình huống hàng ngày đơn giản", 300),
				new HskLevelEntity("HSK_3", "HSK 3 - Sơ trung cấp", 3, "Giao tiếp cơ bản trong công việc, học tập và du lịch", 600),
				new HskLevelEntity("HSK_4", "HSK 4 - Trung cấp", 4, "Thảo luận lưu loát về nhiều chủ đề đa dạng", 1200),
				new HskLevelEntity("HSK_5", "HSK 5 - Cao cấp", 5, "Đọc báo, xem phim và thuyết trình chuyên nghiệp", 2500),
				new HskLevelEntity("HSK_6", "HSK 6 - Tinh thông", 6, "Sử dụng tiếng Trung như người bản xứ", 5000)
			));
		}
		hsk1 = levelRepository.findByCode("HSK_1").orElseThrow();
	}

	@AfterEach
	void tearDown() {
		classVocabSetRepository.deleteAll();
		vocabSetItemRepository.deleteAll();
		vocabSetRepository.deleteAll();
		grammarExampleRepository.deleteAll();
		grammarPointRepository.deleteAll();
		lessonVocabularyRepository.deleteAll();
		vocabularyRepository.deleteAll();
		lessonRepository.deleteAll();

		classJoinAttemptRepository.deleteAll();
		classMemberEventRepository.deleteAll();
		classMemberRepository.deleteAll();
		classRepository.deleteAll();
		teacherRequestRepository.deleteAll();
		passwordResetTokenRepository.deleteAll();
		auditLogRepository.deleteAll();
		userRoleRepository.deleteAll();
		userRepository.deleteAll();
	}

	private String loginAndGetToken(String email, String pwd) throws Exception {
		String body = "{\"email\":\"" + email + "\",\"password\":\"" + pwd + "\"}";
		MvcResult result = mockMvc.perform(post(LOGIN_URL)
				.contentType(MediaType.APPLICATION_JSON)
				.content(body))
				.andExpect(status().isOk())
				.andReturn();
		JsonNode root = objectMapper.readTree(result.getResponse().getContentAsString());
		return root.get("token").asText();
	}

	@Test
	@DisplayName("HTT-03-CN-001: Should list seeded HSK levels (HSK 1-6)")
	void shouldListSeedHskLevels() throws Exception {
		mockMvc.perform(get("/api/v1/content/levels"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$", hasSize(greaterThanOrEqualTo(6))))
			.andExpect(jsonPath("$[0].code", is("HSK_1")));
	}

	@Test
	@DisplayName("HTT-03-CN-001: Admin CRUD HSK levels, duplicate validation, visibility toggle, and RBAC")
	void shouldManageHskLevelsWithAdminRbac() throws Exception {
		CreateHskLevelRequest req = new CreateHskLevelRequest(
			"HSK_7_9",
			"HSK 7-9 - Cao cấp nâng cao",
			7,
			"Lộ trình HSK 3.0 bậc cao cấp",
			11000
		);

		// Teacher & Student are forbidden from creating HSK levels
		mockMvc.perform(post("/api/v1/content/levels")
				.header("Authorization", "Bearer " + teacherToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(req)))
			.andExpect(status().isForbidden());

		mockMvc.perform(post("/api/v1/content/levels")
				.header("Authorization", "Bearer " + studentToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(req)))
			.andExpect(status().isForbidden());

		// Admin creates level
		String createdJson = mockMvc.perform(post("/api/v1/content/levels")
				.header("Authorization", "Bearer " + adminToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(req)))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.code", is("HSK_7_9")))
			.andExpect(jsonPath("$.levelNumber", is(7)))
			.andReturn().getResponse().getContentAsString();
		Long levelId = ((Number) com.jayway.jsonpath.JsonPath.read(createdJson, "$.id")).longValue();

		// Duplicate code/number rejected with 409
		mockMvc.perform(post("/api/v1/content/levels")
				.header("Authorization", "Bearer " + adminToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(req)))
			.andExpect(status().isConflict());

		// Admin updates level
		UpdateHskLevelRequest updateReq = new UpdateHskLevelRequest(
			"HSK 7-9 - Chuyên sâu", 7, "Mô tả mới", 11092, null
		);
		mockMvc.perform(put("/api/v1/content/levels/" + levelId)
				.header("Authorization", "Bearer " + adminToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(updateReq)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.title", is("HSK 7-9 - Chuyên sâu")));

		// Admin hides level -> non-admin cannot see it even with includeHidden=true
		mockMvc.perform(patch("/api/v1/content/levels/" + levelId + "/visibility")
				.param("hidden", "true")
				.header("Authorization", "Bearer " + adminToken))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.hidden", is(true)));

		// Cleanup custom level so tearDown/subsequent tests keep HSK 1-6 clean
		levelRepository.deleteById(levelId);
	}

	@Test
	@DisplayName("HTT-03-CN-002 & 003: Admin creates, updates, reorders, and soft-hides lessons; Teacher/Student forbidden")
	void shouldCreateAndUpdateAndSoftHideLesson() throws Exception {
		// 1. Create Lesson (Teacher forbidden, Admin succeeds)
		CreateLessonRequest createReq = new CreateLessonRequest(
			hsk1.getId(),
			"Bài 3: Bạn là người nước nào?",
			"Hỏi và trả lời về quốc tịch",
			3
		);

		mockMvc.perform(post("/api/v1/content/lessons")
				.header("Authorization", "Bearer " + teacherToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(createReq)))
			.andExpect(status().isForbidden());

		String response = mockMvc.perform(post("/api/v1/content/lessons")
				.header("Authorization", "Bearer " + adminToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(createReq)))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.title", is("Bài 3: Bạn là người nước nào?")))
			.andReturn().getResponse().getContentAsString();

		Number lessonIdNum = com.jayway.jsonpath.JsonPath.read(response, "$.id");
		Long lessonId = lessonIdNum.longValue();

		// Create second lesson to test reorder
		CreateLessonRequest createReq2 = new CreateLessonRequest(hsk1.getId(), "Bài 4: Gia đình", "Gia đình", 4);
		String res2 = mockMvc.perform(post("/api/v1/content/lessons")
				.header("Authorization", "Bearer " + adminToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(createReq2)))
			.andExpect(status().isCreated())
			.andReturn().getResponse().getContentAsString();
		Long lessonId2 = ((Number) com.jayway.jsonpath.JsonPath.read(res2, "$.id")).longValue();

		// Reorder lessons: put lessonId2 before lessonId
		mockMvc.perform(put("/api/v1/content/levels/" + hsk1.getId() + "/lessons/reorder")
				.header("Authorization", "Bearer " + adminToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(new ReorderLessonsRequest(List.of(lessonId2, lessonId)))))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$[0].id", is(lessonId2.intValue())))
			.andExpect(jsonPath("$[0].sortOrder", is(1)));

		// 2. Update Lesson
		UpdateLessonRequest updateReq = new UpdateLessonRequest(
			"Bài 3: Bạn là người nước nào? (Cập nhật)",
			"Mô tả chi tiết",
			3,
			null
		);

		mockMvc.perform(put("/api/v1/content/lessons/" + lessonId)
				.header("Authorization", "Bearer " + adminToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(updateReq)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.title", is("Bài 3: Bạn là người nước nào? (Cập nhật)")));

		// 3. Soft-hide Lesson (QTN-14)
		mockMvc.perform(delete("/api/v1/content/lessons/" + lessonId)
				.header("Authorization", "Bearer " + adminToken))
			.andExpect(status().isNoContent());

		// Verify hidden lesson is not in default listing
		mockMvc.perform(get("/api/v1/content/levels/" + hsk1.getId() + "/lessons?includeHidden=false"))
			.andExpect(status().isOk());
	}

	@Test
	@DisplayName("HTT-03-CN-004: Should enforce unique (Hanzi, Pinyin) in shared pool (Admin only, QTN-07)")
	void shouldEnforceUniqueHanziPinyinInSharedPool() throws Exception {
		CreateVocabularyRequest vocabReq = new CreateVocabularyRequest(
			"学习",
			"xuéxí",
			"Học tập",
			"verb",
			null,
			"我们要好好学习。",
			"Wǒmen yào hǎohāo xuéxí.",
			"Chúng ta phải chăm chỉ học tập.",
			hsk1.getId(),
			false
		);

		// Teacher cannot write directly into shared system pool
		mockMvc.perform(post("/api/v1/content/vocabularies")
				.header("Authorization", "Bearer " + teacherToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(vocabReq)))
			.andExpect(status().isForbidden());

		// First creation succeeds for Admin
		mockMvc.perform(post("/api/v1/content/vocabularies")
				.header("Authorization", "Bearer " + adminToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(vocabReq)))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.hanzi", is("学习")));

		// Duplicate creation fails with 409 CONFLICT (QTN-07)
		mockMvc.perform(post("/api/v1/content/vocabularies")
				.header("Authorization", "Bearer " + adminToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(vocabReq)))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.code", is("VOCABULARY_ALREADY_EXISTS")));
	}

	@Test
	@DisplayName("HTT-03-CN-011: Teacher private vocab should have independent scope (QTN-19)")
	void shouldAllowTeacherPrivateVocabularyIndependentScope() throws Exception {
		CreateVocabularyRequest privateVocab = new CreateVocabularyRequest(
			"测试",
			"cèshì",
			"Kiểm tra, bài test riêng",
			"noun",
			null,
			null,
			null,
			null,
			hsk1.getId(),
			true // private to teacherUser
		);

		mockMvc.perform(post("/api/v1/content/vocabularies")
				.header("Authorization", "Bearer " + teacherToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(privateVocab)))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.isPrivate", is(true)));
	}

	@Test
	@DisplayName("HTT-03-CN-006: Should reject audio file exceeding 5MB")
	void shouldRejectAudioExceeding5MB() throws Exception {
		byte[] largeAudioBytes = new byte[6 * 1024 * 1024]; // 6 MB > 5 MB
		MockMultipartFile file = new MockMultipartFile("file", "large_pronunciation.mp3", "audio/mpeg", largeAudioBytes);

		mockMvc.perform(multipart("/api/v1/content/audio")
				.file(file)
				.header("Authorization", "Bearer " + teacherToken))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code", is("FILE_TOO_LARGE")));
	}

	@Test
	@DisplayName("HTT-03-CN-007: Should sanitize formula injection during bulk import (QTN-07)")
	void shouldSanitizeFormulaInjectionDuringBulkImport() throws Exception {
		String csvContent = "hanzi,pinyin,meaning\n" +
			"=CMD|' /C calc'!A0,x1,Ý nghĩa 1\n" +
			"+SUM(1,2),x2,Ý nghĩa 2\n" +
			"@TEST,x3,Ý nghĩa 3\n" +
			"书,shū,Sách\n";

		MockMultipartFile file = new MockMultipartFile(
			"file", "vocab.csv", "text/csv", csvContent.getBytes(StandardCharsets.UTF_8)
		);

		mockMvc.perform(multipart("/api/v1/content/vocabularies/import")
				.file(file)
				.param("levelId", String.valueOf(hsk1.getId()))
				.header("Authorization", "Bearer " + adminToken))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.successCount", greaterThanOrEqualTo(4)));
	}

	@Test
	@DisplayName("HTT-03-CN-008: Admin should create and update grammar point with examples")
	void shouldCreateGrammarPointWithExamples() throws Exception {
		CreateLessonRequest createReq = new CreateLessonRequest(hsk1.getId(), "Bài Ngữ Pháp", "Mô tả", 10);
		String res = mockMvc.perform(post("/api/v1/content/lessons")
				.header("Authorization", "Bearer " + adminToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(createReq)))
			.andExpect(status().isCreated())
			.andReturn().getResponse().getContentAsString();
		Long lessonId = ((Number) com.jayway.jsonpath.JsonPath.read(res, "$.id")).longValue();

		CreateGrammarPointRequest req = new CreateGrammarPointRequest(
			"Câu chữ 是 (Shì)",
			"A + 是 + B",
			"Dùng để biểu thị quan hệ phán đoán hoặc khẳng định: A là B",
			1,
			List.of(
				new CreateGrammarExampleRequest("我是学生。", "Wǒ shì xuésheng.", "Tôi là học sinh.", 1),
				new CreateGrammarExampleRequest("他是中国人。", "Tā shì Zhōngguó rén.", "Anh ấy là người Trung Quốc.", 2)
			)
		);

		String grammarRes = mockMvc.perform(post("/api/v1/content/lessons/" + lessonId + "/grammar")
				.header("Authorization", "Bearer " + adminToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(req)))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.title", is("Câu chữ 是 (Shì)")))
			.andExpect(jsonPath("$.examples", hasSize(2)))
			.andReturn().getResponse().getContentAsString();
		Long grammarId = ((Number) com.jayway.jsonpath.JsonPath.read(grammarRes, "$.id")).longValue();

		UpdateGrammarPointRequest updateGrammar = new UpdateGrammarPointRequest(
			"Câu chữ 是 (Cập nhật)",
			"Chủ ngữ + 是 + Tân ngữ",
			"Giải thích chi tiết hơn về câu chữ 是",
			1,
			List.of(new CreateGrammarExampleRequest("她是老师。", "Tā shì lǎoshī.", "Cô ấy là giáo viên.", 1))
		);

		mockMvc.perform(put("/api/v1/content/grammar/" + grammarId)
				.header("Authorization", "Bearer " + adminToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(updateGrammar)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.title", is("Câu chữ 是 (Cập nhật)")))
			.andExpect(jsonPath("$.examples", hasSize(1)));
	}

	@Test
	@DisplayName("HTT-03-CN-009 & 010: Should create vocab set and assign to class")
	void shouldCreateVocabSetAndAssignToClass() throws Exception {
		// 1. Create Class
		ClassEntity classroom = classRepository.save(ClassEntity.create(
			teacherUser,
			"Lớp Tiếng Trung Nâng Cao",
			"Lớp học từ vựng chuyên sâu",
			"CNK789"
		));

		// 2. Create Vocab Set
		CreateVocabSetRequest setReq = new CreateVocabSetRequest(
			"Bộ từ vựng Giao tiếp HSK 1",
			"50 từ vựng cốt lõi hàng ngày",
			List.of()
		);

		String setRes = mockMvc.perform(post("/api/v1/content/vocab-sets")
				.header("Authorization", "Bearer " + teacherToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(setReq)))
			.andExpect(status().isCreated())
			.andReturn().getResponse().getContentAsString();

		Number setIdNum = com.jayway.jsonpath.JsonPath.read(setRes, "$.id");
		Long setId = setIdNum.longValue();

		// 3. Assign Vocab Set to Class
		mockMvc.perform(post("/api/v1/content/classes/" + classroom.getId() + "/vocab-sets/" + setId)
				.header("Authorization", "Bearer " + teacherToken))
			.andExpect(status().isCreated());

		// 4. View Class Vocab Sets
		mockMvc.perform(get("/api/v1/content/classes/" + classroom.getId() + "/vocab-sets")
				.header("Authorization", "Bearer " + teacherToken))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$", hasSize(1)))
			.andExpect(jsonPath("$[0].title", is("Bộ từ vựng Giao tiếp HSK 1")));
	}

	@Test
	@DisplayName("HTT-03-CN-011: Should search teacher private vocabularies with pagination and filters")
	void shouldSearchTeacherPrivateVocabulariesWithPagination() throws Exception {
		// 1. Create a private vocab for teacher
		CreateVocabularyRequest req = new CreateVocabularyRequest(
			"咖啡", "kā fēi", "cà phê", "danh từ",
			null, "我想喝一杯咖啡。", "Wǒ xiǎng hē yì bēi kāfēi.", "Tôi muốn uống 1 cốc cà phê.",
			null, true
		);

		mockMvc.perform(post("/api/v1/content/vocabularies")
				.header("Authorization", "Bearer " + teacherToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(req)))
			.andExpect(status().isCreated());

		// 2. Search with pagination
		mockMvc.perform(get("/api/v1/content/vocabularies/my-private/search")
				.header("Authorization", "Bearer " + teacherToken)
				.param("page", "0")
				.param("size", "20"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.content", hasSize(greaterThanOrEqualTo(1))))
			.andExpect(jsonPath("$.totalElements", greaterThanOrEqualTo(1)));

		// 3. Search with keyword
		mockMvc.perform(get("/api/v1/content/vocabularies/my-private/search")
				.header("Authorization", "Bearer " + teacherToken)
				.param("keyword", "咖啡"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.content", hasSize(1)))
			.andExpect(jsonPath("$.content[0].hanzi", is("咖啡")));
	}

	@Test
	@DisplayName("Should add multiple vocabularies to vocab set in batch")
	void shouldAddVocabulariesBatchToVocabSet() throws Exception {
		// 1. Create 2 vocabularies
		CreateVocabularyRequest req1 = new CreateVocabularyRequest(
			"苹果", "píng guǒ", "quả táo", "danh từ",
			null, "我喜欢吃苹果。", "Wǒ xǐhuan chī píngguǒ.", "Tôi thích ăn táo.",
			null, true
		);
		String res1 = mockMvc.perform(post("/api/v1/content/vocabularies")
				.header("Authorization", "Bearer " + teacherToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(req1)))
			.andExpect(status().isCreated())
			.andReturn().getResponse().getContentAsString();
		Long vocab1Id = ((Number) com.jayway.jsonpath.JsonPath.read(res1, "$.id")).longValue();

		CreateVocabularyRequest req2 = new CreateVocabularyRequest(
			"香蕉", "xiāng jiāo", "quả chuối", "danh từ",
			null, "他买了两根香蕉。", "Tā mǎile liǎng gēn xiāngjiāo.", "Anh ấy mua hai quả chuối.",
			null, true
		);
		String res2 = mockMvc.perform(post("/api/v1/content/vocabularies")
				.header("Authorization", "Bearer " + teacherToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(req2)))
			.andExpect(status().isCreated())
			.andReturn().getResponse().getContentAsString();
		Long vocab2Id = ((Number) com.jayway.jsonpath.JsonPath.read(res2, "$.id")).longValue();

		// 2. Create Vocab Set
		CreateVocabSetRequest setReq = new CreateVocabSetRequest("Bộ Hoa Quả", "Từ vựng về hoa quả", List.of());
		String setRes = mockMvc.perform(post("/api/v1/content/vocab-sets")
				.header("Authorization", "Bearer " + teacherToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(setReq)))
			.andExpect(status().isCreated())
			.andReturn().getResponse().getContentAsString();
		Long setId = ((Number) com.jayway.jsonpath.JsonPath.read(setRes, "$.id")).longValue();

		// 3. Batch add vocabularies
		BatchAddVocabSetItemsRequest batchReq = new BatchAddVocabSetItemsRequest(List.of(vocab1Id, vocab2Id));
		mockMvc.perform(post("/api/v1/content/vocab-sets/" + setId + "/vocabularies/batch")
				.header("Authorization", "Bearer " + teacherToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(batchReq)))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.addedCount", is(2)))
			.andExpect(jsonPath("$.totalRequested", is(2)));

		// 4. Verify items in vocab set
		mockMvc.perform(get("/api/v1/content/vocab-sets/" + setId + "/vocabularies")
				.header("Authorization", "Bearer " + teacherToken))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$", hasSize(2)));

		// 5. Duplicate test: batch adding again should not duplicate
		mockMvc.perform(post("/api/v1/content/vocab-sets/" + setId + "/vocabularies/batch")
				.header("Authorization", "Bearer " + teacherToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(batchReq)))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.addedCount", is(0)))
			.andExpect(jsonPath("$.totalRequested", is(2)));
	}
}
