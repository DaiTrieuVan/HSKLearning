package com.hsk.listening;

import static org.hamcrest.Matchers.containsString;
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
import com.hsk.listening.repository.ListeningVideoCueRepository;
import com.hsk.listening.repository.ListeningVideoProgressRepository;
import com.hsk.listening.repository.ListeningVideoRepository;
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
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("h2")
class ListeningVideoH2Test {

	private static final String LOGIN_URL = "/api/v1/auth/login";
	private static final String BASE_URL = "/api/v1/listening-videos";

	private static final String TEACHER_EMAIL = "lv_teacher@test.com";
	private static final String PLAIN_TEACHER_EMAIL = "lv_plain_teacher@test.com";
	private static final String STUDENT1_EMAIL = "lv_student1@test.com";
	private static final String STUDENT2_EMAIL = "lv_student2@test.com";
	private static final String PASSWORD = "Password123";

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private RegistrationService registrationService;

	@Autowired
	private UserRepository userRepository;

	@Autowired
	private RoleRepository roleRepository;

	@Autowired
	private UserRoleRepository userRoleRepository;

	@Autowired
	private ListeningVideoRepository videoRepository;

	@Autowired
	private ListeningVideoCueRepository cueRepository;

	@Autowired
	private ListeningVideoProgressRepository progressRepository;

	@Autowired
	private AuditLogRepository auditLogRepository;

	private final ObjectMapper objectMapper = new ObjectMapper();
	private String teacherToken;
	private String plainTeacherToken;
	private String student1Token;
	private String student2Token;

	@BeforeEach
	void setUp() throws Exception {
		cleanTestData();
		registerUser(TEACHER_EMAIL, "Cô Giáo Nghe", RoleCode.ADMIN);
		registerUser(PLAIN_TEACHER_EMAIL, "Giáo Viên Thường", RoleCode.TEACHER);
		registerUser(STUDENT1_EMAIL, "Học Sinh 1", null);
		registerUser(STUDENT2_EMAIL, "Học Sinh 2", null);

		teacherToken = loginAndGetToken(TEACHER_EMAIL);
		plainTeacherToken = loginAndGetToken(PLAIN_TEACHER_EMAIL);
		student1Token = loginAndGetToken(STUDENT1_EMAIL);
		student2Token = loginAndGetToken(STUDENT2_EMAIL);
	}

	@AfterEach
	void tearDown() {
		cleanTestData();
	}

	private void cleanTestData() {
		progressRepository.deleteAll();
		cueRepository.deleteAll();
		videoRepository.deleteAll();
		auditLogRepository.deleteAll();
		for (String email : List.of(TEACHER_EMAIL, PLAIN_TEACHER_EMAIL, STUDENT1_EMAIL, STUDENT2_EMAIL)) {
			userRepository.findByEmailIgnoreCase(email).ifPresent(user -> {
				userRoleRepository.deleteAll(userRoleRepository.findByUser_Id(user.getId()));
				userRepository.delete(user);
			});
		}
	}

	private void registerUser(String email, String fullName, RoleCode extraRole) {
		registrationService.registerStudent(new RegisterStudentRequest(fullName, email, PASSWORD, PASSWORD));
		if (extraRole != null) {
			UserEntity user = userRepository.findByEmailIgnoreCase(email).orElseThrow();
			RoleEntity role = roleRepository.findByCode(extraRole).orElseThrow();
			userRoleRepository.save(UserRoleEntity.of(user, role, null));
		}
	}

	private String loginAndGetToken(String email) throws Exception {
		String body = objectMapper.writeValueAsString(Map.of("email", email, "password", PASSWORD));
		MvcResult res = mockMvc.perform(post(LOGIN_URL)
						.contentType(MediaType.APPLICATION_JSON)
						.content(body))
				.andExpect(status().isOk())
				.andReturn();
		return objectMapper.readTree(res.getResponse().getContentAsString()).path("token").asText();
	}

	@Test
	@DisplayName("Giáo viên tạo bài nghe PUBLIC, học sinh xem danh sách, hoàn thành từng câu và nhận +20 XP idempotent")
	void teacherCreatesPublicVideoAndStudentCompletesWithIdempotentXp() throws Exception {
		String createBody = objectMapper.writeValueAsString(Map.of(
				"youtubeUrl", "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
				"title", "HSK 1 - Bài 1: Xin chào",
				"description", "Luyện nghe chào hỏi",
				"hskLevel", 1,
				"category", "HSK_3_0",
				"visibility", "PUBLIC",
				"cues", List.of(
						Map.of("startMs", 0, "endMs", 3000, "hanzi", "你好", "pinyin", "Nǐ hǎo", "translationVi", "Xin chào"),
						Map.of("startMs", 3000, "endMs", 6500, "hanzi", "谢谢", "pinyin", "Xièxie", "translationVi", "Cảm ơn")
				)
		));

		MvcResult createdRes = mockMvc.perform(post(BASE_URL)
						.header("Authorization", "Bearer " + teacherToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(createBody))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.youtubeVideoId", is("dQw4w9WgXcQ")))
				.andExpect(jsonPath("$.visibility", is("PUBLIC")))
				.andExpect(jsonPath("$.cues", hasSize(2)))
				.andReturn();

		JsonNode createdJson = objectMapper.readTree(createdRes.getResponse().getContentAsString());
		long videoId = createdJson.path("id").asLong();
		long cue1Id = createdJson.path("cues").get(0).path("id").asLong();
		long cue2Id = createdJson.path("cues").get(1).path("id").asLong();

		// Học sinh 1 lọc danh sách theo hskLevel=1 & category=HSK_3_0
		mockMvc.perform(get(BASE_URL)
						.param("hskLevel", "1")
						.param("category", "HSK_3_0")
						.header("Authorization", "Bearer " + student1Token))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(greaterThanOrEqualTo(1))))
				.andExpect(jsonPath("$[0].id", is((int) videoId)))
				.andExpect(jsonPath("$[0].cueCount", is(2)))
				.andExpect(jsonPath("$[0].progressPercent", is(0)));

		// Mở chi tiết bài nghe -> playCount tăng lên 1
		mockMvc.perform(get(BASE_URL + "/" + videoId)
						.header("Authorization", "Bearer " + student1Token))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.playCount", is(1)))
				.andExpect(jsonPath("$.cues", hasSize(2)));

		// Hoàn thành câu 1 -> 50%, chưa thưởng XP
		mockMvc.perform(post(BASE_URL + "/" + videoId + "/progress")
						.header("Authorization", "Bearer " + student1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("completedCueId", cue1Id, "lastCueIndex", 1))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.completedCount", is(1)))
				.andExpect(jsonPath("$.progressPercent", is(50)))
				.andExpect(jsonPath("$.isCompleted", is(false)))
				.andExpect(jsonPath("$.xpAwarded", is(0)));

		// Hoàn thành câu 2 -> 100%, thưởng +20 XP
		mockMvc.perform(post(BASE_URL + "/" + videoId + "/progress")
						.header("Authorization", "Bearer " + student1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("completedCueId", cue2Id, "lastCueIndex", 1))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.completedCount", is(2)))
				.andExpect(jsonPath("$.progressPercent", is(100)))
				.andExpect(jsonPath("$.isCompleted", is(true)))
				.andExpect(jsonPath("$.xpAwarded", is(20)));

		// Gửi lại hoàn thành câu 2 -> Idempotent, không cộng XP lần 2
		mockMvc.perform(post(BASE_URL + "/" + videoId + "/progress")
						.header("Authorization", "Bearer " + student1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("completedCueId", cue2Id, "lastCueIndex", 1))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.xpAwarded", is(0)));
	}

	@Test
	@DisplayName("Học sinh tạo video luôn bị ép về PRIVATE và học sinh khác không thể xem hay xóa")
	void studentPrivateVideoIsolatedFromOtherStudents() throws Exception {
		String createBody = objectMapper.writeValueAsString(Map.of(
				"youtubeUrl", "https://youtu.be/abc123XYZ_9",
				"title", "Video tự học của SV1",
				"hskLevel", 2,
				"visibility", "PUBLIC",
				"cues", List.of(
						Map.of("startMs", 1000, "endMs", 4000, "hanzi", "早上好", "pinyin", "Zǎoshang hǎo", "translationVi", "Chào buổi sáng")
				)
		));

		MvcResult createdRes = mockMvc.perform(post(BASE_URL)
						.header("Authorization", "Bearer " + student1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(createBody))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.visibility", is("PRIVATE")))
				.andReturn();

		long privateVideoId = objectMapper.readTree(createdRes.getResponse().getContentAsString()).path("id").asLong();

		// SV2 không thể truy cập chi tiết (403)
		mockMvc.perform(get(BASE_URL + "/" + privateVideoId)
						.header("Authorization", "Bearer " + student2Token))
				.andExpect(status().isForbidden());

		// SV2 không thể xóa (403)
		mockMvc.perform(delete(BASE_URL + "/" + privateVideoId)
						.header("Authorization", "Bearer " + student2Token))
				.andExpect(status().isForbidden());

		// SV1 (chủ sở hữu) xóa thành công (204)
		mockMvc.perform(delete(BASE_URL + "/" + privateVideoId)
						.header("Authorization", "Bearer " + student1Token))
				.andExpect(status().isNoContent());
	}

	@Test
	@DisplayName("Từ chối URL YouTube không hợp lệ hoặc mốc thời gian startMs >= endMs (400 VALIDATION_FAILED)")
	void rejectsInvalidYouTubeUrlAndInvalidTimestamps() throws Exception {
		String badUrlBody = objectMapper.writeValueAsString(Map.of(
				"youtubeUrl", "https://example.com/not-youtube",
				"title", "Bad URL",
				"hskLevel", 1,
				"cues", List.of(Map.of("startMs", 0, "endMs", 3000, "hanzi", "你好"))
		));

		mockMvc.perform(post(BASE_URL)
						.header("Authorization", "Bearer " + teacherToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(badUrlBody))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code", is("VALIDATION_FAILED")));

		String badTimeBody = objectMapper.writeValueAsString(Map.of(
				"youtubeUrl", "https://youtu.be/dQw4w9WgXcQ",
				"title", "Bad Time",
				"hskLevel", 1,
				"cues", List.of(Map.of("startMs", 5000, "endMs", 3000, "hanzi", "你好"))
		));

		mockMvc.perform(post(BASE_URL)
						.header("Authorization", "Bearer " + teacherToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(badTimeBody))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code", is("VALIDATION_FAILED")));
	}

	@Test
	@DisplayName("Phân tích phụ đề chuẩn .SRT thành danh sách câu có mốc thời gian chính xác")
	void parsesSrtSubtitlesAccurately() throws Exception {
		String srt = """
				1
				00:00:01,500 --> 00:00:04,200
				你好

				2
				00:00:04,500 --> 00:00:08,000
				我很高兴认识你
				""";

		mockMvc.perform(post(BASE_URL + "/enrich-cues")
						.header("Authorization", "Bearer " + student1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("srtText", srt, "enrichWithAi", false))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.cues", hasSize(2)))
				.andExpect(jsonPath("$.cues[0].startMs", is(1500)))
				.andExpect(jsonPath("$.cues[0].endMs", is(4200)))
				.andExpect(jsonPath("$.cues[0].hanzi", is("你好")))
				.andExpect(jsonPath("$.cues[1].startMs", is(4500)))
				.andExpect(jsonPath("$.cues[1].endMs", is(8000)))
				.andExpect(jsonPath("$.cues[1].hanzi", is("我很高兴认识你")));
	}

	@Test
	@DisplayName("Admin thấy mọi video (kể cả của người khác & đang ẩn), sửa được link YouTube/thumbnail/cues và bật tắt PUBLIC/PRIVATE")
	void adminEditsLinkMetadataCuesAndTogglesVisibility() throws Exception {
		// Giáo viên thường tạo video (mặc định bị ép PRIVATE, giống trường hợp dữ liệu mẫu do teacher tạo)
		String createBody = objectMapper.writeValueAsString(Map.of(
				"youtubeUrl", "https://www.youtube.com/watch?v=9H4m1oG8G1A",
				"title", "Bài nghe mẫu link hỏng",
				"description", "Mô tả cũ",
				"hskLevel", 1,
				"category", "HSK_3_0",
				"visibility", "PUBLIC",
				"cues", List.of(
						Map.of("startMs", 0, "endMs", 2500, "hanzi", "你好", "pinyin", "Nǐ hǎo", "translationVi", "Xin chào")
				)
		));

		MvcResult createdRes = mockMvc.perform(post(BASE_URL)
						.header("Authorization", "Bearer " + plainTeacherToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(createBody))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.visibility", is("PRIVATE")))
				.andReturn();
		long videoId = objectMapper.readTree(createdRes.getResponse().getContentAsString()).path("id").asLong();

		// Admin xem danh sách với filter visibility=PRIVATE -> vẫn thấy và có isOwner=true
		mockMvc.perform(get(BASE_URL)
						.param("visibility", "PRIVATE")
						.header("Authorization", "Bearer " + teacherToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(1)))
				.andExpect(jsonPath("$[0].id", is((int) videoId)))
				.andExpect(jsonPath("$[0].isOwner", is(true)));

		// Admin dùng PUT đổi sang link YouTube thật, đổi tiêu đề, HSK 3, category, bật PUBLIC và cập nhật 2 câu lời thoại mới
		String updateBody = objectMapper.writeValueAsString(Map.of(
				"youtubeUrl", "https://youtu.be/M7lc1UVf-VE",
				"title", "HSK 3 - Bài nghe đã thay link thật",
				"description", "Mô tả mới đã cập nhật",
				"hskLevel", 3,
				"category", "DAILY_CONVERSATION",
				"visibility", "PUBLIC",
				"cues", List.of(
						Map.of("startMs", 500, "endMs", 3500, "hanzi", "请问去北京怎么走？", "pinyin", "Qǐngwèn qù Běijīng zěnme zǒu?", "translationVi", "Xin hỏi đi Bắc Kinh thế nào?"),
						Map.of("startMs", 3600, "endMs", 7000, "hanzi", "一直往前走", "pinyin", "Yìzhí wǎng qián zǒu", "translationVi", "Cứ đi thẳng về phía trước")
				)
		));

		mockMvc.perform(put(BASE_URL + "/" + videoId)
						.header("Authorization", "Bearer " + teacherToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(updateBody))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.youtubeVideoId", is("M7lc1UVf-VE")))
				.andExpect(jsonPath("$.thumbnailUrl", containsString("M7lc1UVf-VE")))
				.andExpect(jsonPath("$.title", is("HSK 3 - Bài nghe đã thay link thật")))
				.andExpect(jsonPath("$.hskLevel", is(3)))
				.andExpect(jsonPath("$.category", is("DAILY_CONVERSATION")))
				.andExpect(jsonPath("$.visibility", is("PUBLIC")))
				.andExpect(jsonPath("$.cues", hasSize(2)))
				.andExpect(jsonPath("$.cues[1].hanzi", is("一直往前走")));

		// Học sinh 1 thấy bài nghe sau khi Admin chuyển sang PUBLIC
		mockMvc.perform(get(BASE_URL)
						.header("Authorization", "Bearer " + student1Token))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(1)))
				.andExpect(jsonPath("$[0].id", is((int) videoId)));

		// Admin tắt công khai bằng PATCH /visibility -> PRIVATE
		mockMvc.perform(patch(BASE_URL + "/" + videoId + "/visibility")
						.header("Authorization", "Bearer " + teacherToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("visibility", "PRIVATE"))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.visibility", is("PRIVATE")));

		// Học sinh 1 không còn thấy bài nghe đó nữa
		mockMvc.perform(get(BASE_URL)
						.header("Authorization", "Bearer " + student1Token))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(0)));

		// Admin vẫn thấy trong tab Đang ẩn (PRIVATE)
		mockMvc.perform(get(BASE_URL)
						.param("visibility", "PRIVATE")
						.header("Authorization", "Bearer " + teacherToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$", hasSize(1)))
				.andExpect(jsonPath("$[0].id", is((int) videoId)));
	}

	@Test
	@DisplayName("RBAC: Teacher/Student không được sửa bài người khác hoặc gọi PATCH visibility, và tự sửa bài của mình luôn bị giữ PRIVATE")
	void enforcesRbacOnUpdateAndVisibilityToggle() throws Exception {
		// Admin tạo bài nghe PUBLIC
		String adminCreateBody = objectMapper.writeValueAsString(Map.of(
				"youtubeUrl", "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
				"title", "Bài nghe hệ thống",
				"hskLevel", 1,
				"category", "HSK_3_0",
				"visibility", "PUBLIC",
				"cues", List.of(Map.of("startMs", 0, "endMs", 2000, "hanzi", "你好"))
		));
		MvcResult adminRes = mockMvc.perform(post(BASE_URL)
						.header("Authorization", "Bearer " + teacherToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(adminCreateBody))
				.andExpect(status().isCreated())
				.andReturn();
		long adminVideoId = objectMapper.readTree(adminRes.getResponse().getContentAsString()).path("id").asLong();

		// Teacher thường không thể sửa bài của Admin (403)
		mockMvc.perform(put(BASE_URL + "/" + adminVideoId)
						.header("Authorization", "Bearer " + plainTeacherToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(adminCreateBody))
				.andExpect(status().isForbidden());

		// Student không thể gọi PATCH /visibility (403)
		mockMvc.perform(patch(BASE_URL + "/" + adminVideoId + "/visibility")
						.header("Authorization", "Bearer " + student1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("visibility", "PRIVATE"))))
				.andExpect(status().isForbidden());

		// Teacher thường cũng không thể gọi PATCH /visibility (403)
		mockMvc.perform(patch(BASE_URL + "/" + adminVideoId + "/visibility")
						.header("Authorization", "Bearer " + plainTeacherToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("visibility", "PRIVATE"))))
				.andExpect(status().isForbidden());

		// Student tạo video cá nhân rồi tự sửa và cố gửi visibility=PUBLIC -> vẫn bị ép PRIVATE
		MvcResult studentRes = mockMvc.perform(post(BASE_URL)
						.header("Authorization", "Bearer " + student1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(adminCreateBody))
				.andExpect(status().isCreated())
				.andReturn();
		long studentVideoId = objectMapper.readTree(studentRes.getResponse().getContentAsString()).path("id").asLong();

		mockMvc.perform(put(BASE_URL + "/" + studentVideoId)
						.header("Authorization", "Bearer " + student1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of(
								"youtubeUrl", "https://youtu.be/abc123XYZ_9",
								"title", "Video tự học đã sửa",
								"hskLevel", 2,
								"category", "CUSTOM",
								"visibility", "PUBLIC",
								"cues", List.of(Map.of("startMs", 0, "endMs", 2500, "hanzi", "再见"))
						))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.youtubeVideoId", is("abc123XYZ_9")))
				.andExpect(jsonPath("$.visibility", is("PRIVATE")));
	}

	@Test
	@DisplayName("Endpoint tự động bóc tách YouTube & Audio validate chặt URL và định dạng tệp")
	void validatesAutoExtractEndpoints() throws Exception {
		// Thiếu xác thực -> 401
		mockMvc.perform(post(BASE_URL + "/extract-youtube-captions")
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("youtubeUrl", "https://youtu.be/dQw4w9WgXcQ"))))
				.andExpect(status().isUnauthorized());

		// URL YouTube không hợp lệ -> 400 VALIDATION_FAILED
		mockMvc.perform(post(BASE_URL + "/extract-youtube-captions")
						.header("Authorization", "Bearer " + teacherToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("youtubeUrl", "https://example.com/invalid"))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code", is("VALIDATION_FAILED")));

		// Tệp upload sai định dạng (.txt) -> 400 VALIDATION_FAILED
		MockMultipartFile invalidFile = new MockMultipartFile(
				"file", "notes.txt", "text/plain", "not audio".getBytes()
		);
		mockMvc.perform(multipart(BASE_URL + "/transcribe-audio")
						.file(invalidFile)
						.param("enrichWithAi", "true")
						.header("Authorization", "Bearer " + teacherToken))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code", is("VALIDATION_FAILED")));
	}
}