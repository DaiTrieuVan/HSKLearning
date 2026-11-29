package com.hsk.content;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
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
import com.hsk.classroom.domain.ClassEntity;
import com.hsk.classroom.repository.ClassRepository;
import com.hsk.content.domain.VocabSetEntity;
import com.hsk.content.domain.VocabSetItemEntity;
import com.hsk.content.domain.VocabularyEntity;
import com.hsk.content.repository.ClassVocabSetRepository;
import com.hsk.content.repository.VocabSetItemRepository;
import com.hsk.content.repository.VocabSetRepository;
import com.hsk.content.repository.VocabularyRepository;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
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
class TeacherVocabSetManagementH2Test {

	private static final String LOGIN_URL = "/api/v1/auth/login";
	private static final String TEACHER_1_EMAIL = "teacher_vocab_ws_1@test.com";
	private static final String TEACHER_2_EMAIL = "teacher_vocab_ws_2@test.com";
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
	private VocabSetRepository vocabSetRepository;

	@Autowired
	private VocabSetItemRepository vocabSetItemRepository;

	@Autowired
	private ClassVocabSetRepository classVocabSetRepository;

	@Autowired
	private VocabularyRepository vocabularyRepository;

	private UserEntity teacher1;
	private String teacher1Token;
	private String teacher2Token;

	private ClassEntity classA;
	private ClassEntity classB;
	private VocabSetEntity vocabSet;
	private VocabularyEntity word1;
	private VocabularyEntity word2;
	private VocabularyEntity word3;

	@BeforeEach
	void setUp() throws Exception {
		tearDown();

		RoleEntity teacherRole = roleRepository.findByCode(RoleCode.TEACHER).orElseThrow();

		registrationService.registerStudent(new RegisterStudentRequest("Cô Mai", TEACHER_1_EMAIL, PASSWORD, PASSWORD));
		teacher1 = userRepository.findByEmailIgnoreCase(TEACHER_1_EMAIL).orElseThrow();
		userRoleRepository.save(UserRoleEntity.of(teacher1, teacherRole, null));
		teacher1Token = loginAndGetToken(TEACHER_1_EMAIL, PASSWORD);

		registrationService.registerStudent(new RegisterStudentRequest("Thầy Nam", TEACHER_2_EMAIL, PASSWORD, PASSWORD));
		UserEntity teacher2 = userRepository.findByEmailIgnoreCase(TEACHER_2_EMAIL).orElseThrow();
		userRoleRepository.save(UserRoleEntity.of(teacher2, teacherRole, null));
		teacher2Token = loginAndGetToken(TEACHER_2_EMAIL, PASSWORD);

		classA = classRepository.save(ClassEntity.create(teacher1, "HSK 1 - Sáng", "Lớp sáng", "VSCL01"));
		classB = classRepository.save(ClassEntity.create(teacher1, "HSK 1 - Tối", "Lớp tối", "VSCL02"));

		vocabSet = vocabSetRepository.save(new VocabSetEntity(
			teacher1.getId(), null, "Bộ HSK 1 Chủ đề Giao tiếp", "Mô tả ban đầu", false, "#10b981"
		));

		word1 = vocabularyRepository.save(new VocabularyEntity("你好", "nǐ hǎo", "xin chào", "thán từ", null, null, null, null, null, teacher1.getId()));
		word2 = vocabularyRepository.save(new VocabularyEntity("谢谢", "xièxie", "cảm ơn", "động từ", null, null, null, null, null, teacher1.getId()));
		word3 = vocabularyRepository.save(new VocabularyEntity("再见", "zàijiàn", "tạm biệt", "động từ", null, null, null, null, null, teacher1.getId()));

		vocabSetItemRepository.save(new VocabSetItemEntity(vocabSet, word1, 1));
		vocabSetItemRepository.save(new VocabSetItemEntity(vocabSet, word2, 2));
		vocabSetItemRepository.save(new VocabSetItemEntity(vocabSet, word3, 3));
	}

	@AfterEach
	void tearDown() {
		classVocabSetRepository.deleteAll();
		vocabSetItemRepository.deleteAll();
		vocabSetRepository.deleteAll();
		vocabularyRepository.deleteAll();
		classRepository.deleteAll();
		userRoleRepository.deleteAll();
		userRepository.deleteAll();
	}

	private String loginAndGetToken(String email, String password) throws Exception {
		String body = objectMapper.writeValueAsString(Map.of("email", email, "password", password));
		MvcResult result = mockMvc.perform(post(LOGIN_URL)
				.contentType(MediaType.APPLICATION_JSON)
				.content(body))
			.andExpect(status().isOk())
			.andReturn();
		JsonNode root = objectMapper.readTree(result.getResponse().getContentAsString(StandardCharsets.UTF_8));
		return root.get("token").asText();
	}

	@Test
	@DisplayName("Assign class idempotently, list sets with assignedClasses, and unassign class")
	void shouldAssignIdempotentlyAndUnassignClass() throws Exception {
		// Assign class A twice (must be idempotent, no duplicate PK failure)
		mockMvc.perform(post("/api/v1/content/classes/{classId}/vocab-sets/{setId}", classA.getId(), vocabSet.getId())
				.header("Authorization", "Bearer " + teacher1Token))
			.andExpect(status().isCreated());

		mockMvc.perform(post("/api/v1/content/classes/{classId}/vocab-sets/{setId}", classA.getId(), vocabSet.getId())
				.header("Authorization", "Bearer " + teacher1Token))
			.andExpect(status().isCreated());

		// Assign class B
		mockMvc.perform(post("/api/v1/content/classes/{classId}/vocab-sets/{setId}", classB.getId(), vocabSet.getId())
				.header("Authorization", "Bearer " + teacher1Token))
			.andExpect(status().isCreated());

		// GET /vocab-sets returns itemCount=3, color, and 2 assignedClasses
		mockMvc.perform(get("/api/v1/content/vocab-sets")
				.header("Authorization", "Bearer " + teacher1Token))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$", hasSize(1)))
			.andExpect(jsonPath("$[0].itemCount", is(3)))
			.andExpect(jsonPath("$[0].color", is("#10b981")))
			.andExpect(jsonPath("$[0].assignedClasses", hasSize(2)));

		// Another teacher cannot unassign class A
		mockMvc.perform(delete("/api/v1/content/classes/{classId}/vocab-sets/{setId}", classA.getId(), vocabSet.getId())
				.header("Authorization", "Bearer " + teacher2Token))
			.andExpect(status().isForbidden());

		// Owner unassigns class A
		mockMvc.perform(delete("/api/v1/content/classes/{classId}/vocab-sets/{setId}", classA.getId(), vocabSet.getId())
				.header("Authorization", "Bearer " + teacher1Token))
			.andExpect(status().isNoContent());

		// Verify only 1 assigned class remains
		mockMvc.perform(get("/api/v1/content/vocab-sets")
				.header("Authorization", "Bearer " + teacher1Token))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$[0].assignedClasses", hasSize(1)))
			.andExpect(jsonPath("$[0].assignedClasses[0].classId", is(classB.getId().intValue())));
	}

	@Test
	@DisplayName("Batch remove words from vocab set and enforce owner permission")
	void shouldBatchRemoveWordsAndEnforceOwnership() throws Exception {
		String payload = objectMapper.writeValueAsString(Map.of(
			"vocabularyIds", List.of(word1.getId(), word2.getId(), word2.getId())
		));

		// Non-owner teacher blocked with 403
		mockMvc.perform(post("/api/v1/content/vocab-sets/{setId}/vocabularies/batch-remove", vocabSet.getId())
				.header("Authorization", "Bearer " + teacher2Token)
				.contentType(MediaType.APPLICATION_JSON)
				.content(payload))
			.andExpect(status().isForbidden());

		// Owner removes 2 distinct words
		mockMvc.perform(post("/api/v1/content/vocab-sets/{setId}/vocabularies/batch-remove", vocabSet.getId())
				.header("Authorization", "Bearer " + teacher1Token)
				.contentType(MediaType.APPLICATION_JSON)
				.content(payload))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.removedCount", is(2)))
			.andExpect(jsonPath("$.totalRequested", is(2)));

		// Verify only word3 remains
		mockMvc.perform(get("/api/v1/content/vocab-sets/{setId}/vocabularies", vocabSet.getId())
				.header("Authorization", "Bearer " + teacher1Token))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$", hasSize(1)))
			.andExpect(jsonPath("$[0].id", is(word3.getId().intValue())));
	}

	@Test
	@DisplayName("Update vocab set title, description, and color")
	void shouldUpdateVocabSetMetadata() throws Exception {
		String updatePayload = objectMapper.writeValueAsString(Map.of(
			"title", "Bộ HSK 1 Nâng cao",
			"description", "Mô tả chi tiết rất dài để kiểm tra lưu trữ và hiển thị đúng ở khung chi tiết bên phải.",
			"color", "#3B82F6"
		));

		mockMvc.perform(put("/api/v1/content/vocab-sets/{setId}", vocabSet.getId())
				.header("Authorization", "Bearer " + teacher1Token)
				.contentType(MediaType.APPLICATION_JSON)
				.content(updatePayload))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.title", is("Bộ HSK 1 Nâng cao")))
			.andExpect(jsonPath("$.color", is("#3B82F6")));
	}
}
