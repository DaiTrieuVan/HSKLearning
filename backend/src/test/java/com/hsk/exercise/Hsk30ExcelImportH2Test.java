package com.hsk.exercise;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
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
class Hsk30ExcelImportH2Test {

	private static final String LOGIN_URL = "/api/v1/auth/login";
	private static final String HSK30_URL = "/api/hsk30/exams";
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
	private AuditLogRepository auditLogRepository;

	private final ObjectMapper objectMapper = new ObjectMapper().findAndRegisterModules();

	private String teacherToken;
	private String studentToken;

	@BeforeEach
	void setUp() throws Exception {
		tearDown();
		teacherToken = registerAndLogin("Giáo viên Import", "import_teacher@test.com", true);
		studentToken = registerAndLogin("Học sinh Import", "import_student@test.com", false);
	}

	@AfterEach
	void tearDown() {
		auditLogRepository.deleteAll();
		userRoleRepository.deleteAll();
		userRepository.deleteAll();
	}

	private String registerAndLogin(String fullName, String email, boolean isTeacher) throws Exception {
		registrationService.registerStudent(new RegisterStudentRequest(fullName, email, PASSWORD, PASSWORD));
		if (isTeacher) {
			UserEntity user = userRepository.findByEmailIgnoreCase(email).orElseThrow();
			RoleEntity teacherRole = roleRepository.findByCode(RoleCode.TEACHER).orElseThrow();
			userRoleRepository.save(UserRoleEntity.of(user, teacherRole, null));
		}
		MvcResult res = mockMvc.perform(post(LOGIN_URL)
						.contentType(MediaType.APPLICATION_JSON)
						.content(String.format("{\"email\":\"%s\",\"password\":\"%s\"}", email, PASSWORD)))
				.andExpect(status().isOk())
				.andReturn();
		JsonNode node = objectMapper.readTree(res.getResponse().getContentAsString());
		return node.hasNonNull("token") ? node.get("token").asText() : node.get("accessToken").asText();
	}

	@Test
	@DisplayName("Tải file mẫu Excel HSK 1 (3.0), điền dữ liệu tiếng Trung + xuống dòng + kho A-F, và parse lại chính xác")
	void downloadTemplateAndParseExcelRoundTrip() throws Exception {
		// 1. Học sinh bị chặn 403
		mockMvc.perform(get(HSK30_URL + "/templates/1/excel")
						.header("Authorization", "Bearer " + studentToken))
				.andExpect(status().isForbidden());

		// 2. Giáo viên tải file mẫu .xlsx
		MvcResult dlRes = mockMvc.perform(get(HSK30_URL + "/templates/1/excel")
						.header("Authorization", "Bearer " + teacherToken))
				.andExpect(status().isOk())
				.andReturn();

		byte[] templateBytes = dlRes.getResponse().getContentAsByteArray();
		assertTrue(templateBytes.length > 1000);

		// 3. Mở file mẫu, kiểm tra 3 sheet và điền dữ liệu mẫu cho Câu 1, Câu 16 (hội thoại nhiều dòng) và KhoChung_AF
		byte[] populatedBytes;
		try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(templateBytes));
			 ByteArrayOutputStream out = new ByteArrayOutputStream()) {
			assertEquals(3, wb.getNumberOfSheets());
			Sheet qSheet = wb.getSheet("CauHoi_1_40");
			Sheet poolSheet = wb.getSheet("KhoChung_AF");
			assertEquals(40, qSheet.getLastRowNum());
			assertEquals(24, poolSheet.getLastRowNum());

			// Câu 1 (Nghe P1)
			Row r1 = qSheet.getRow(1);
			r1.getCell(2).setCellValue("我想买一辆红车。");
			r1.getCell(3).setCellValue("Wǒ xiǎng mǎi yí liàng hóng chē.");
			r1.getCell(7).setCellValue("a");
			r1.getCell(8).setCellValue("Chọn tranh xe hơi đỏ");
			r1.getCell(10).setCellValue("track_01.mp3");
			r1.getCell(11).setCellValue("car_red.jpg");

			// Câu 16 (Hội thoại xuống dòng)
			Row r16 = qSheet.getRow(16);
			r16.getCell(2).setCellValue("男：你每天几点起床？\n女：六点。\n问：女的几点起床？");
			r16.getCell(4).setCellValue("六点");
			r16.getCell(5).setCellValue("七点");
			r16.getCell(6).setCellValue("八点");
			r16.getCell(7).setCellValue("A");

			// KhoChung_AF dòng 1 (LISTEN_IMAGE_MATCH - A) và dòng 19 (READ_WORD_BANK - A)
			Row p1 = poolSheet.getRow(1);
			p1.getCell(3).setCellValue("Trường học (学校)");
			p1.getCell(5).setCellValue("school.jpg");

			Row pWord = poolSheet.getRow(19);
			pWord.getCell(3).setCellValue("高兴");
			pWord.getCell(4).setCellValue("gāoxìng");

			wb.write(out);
			populatedBytes = out.toByteArray();
		}

		// 4. Upload file vừa điền lên /parse-excel
		MockMultipartFile multipartFile = new MockMultipartFile(
				"file",
				"HSK1_test.xlsx",
				"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
				populatedBytes
		);

		mockMvc.perform(multipart(HSK30_URL + "/parse-excel")
						.file(multipartFile)
						.header("Authorization", "Bearer " + teacherToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.questions", hasSize(2)))
				.andExpect(jsonPath("$.questions[0].questionNumber", is(1)))
				.andExpect(jsonPath("$.questions[0].correctKey", is("A")))
				.andExpect(jsonPath("$.questions[0].audioFileName", is("track_01.mp3")))
				.andExpect(jsonPath("$.questions[0].imageAFileName", is("car_red.jpg")))
				.andExpect(jsonPath("$.questions[1].questionNumber", is(16)))
				.andExpect(jsonPath("$.questions[1].content", is("男：你每天几点起床？\n女：六点。\n问：女的几点起床？")))
				.andExpect(jsonPath("$.questions[1].optionA", is("六点")))
				.andExpect(jsonPath("$.sharedPools.LISTEN_IMAGE_MATCH[0].key", is("A")))
				.andExpect(jsonPath("$.sharedPools.LISTEN_IMAGE_MATCH[0].imageFileName", is("school.jpg")))
				.andExpect(jsonPath("$.sharedPools.READ_WORD_BANK[0].content", is("高兴")))
				.andExpect(jsonPath("$.sharedPools.READ_WORD_BANK[0].pinyin", is("gāoxìng")))
				.andExpect(jsonPath("$.warnings", hasSize(0)));
	}

	@Test
	@DisplayName("Tải file mẫu Excel HSK 2 (60 câu gồm Viết) và parse chuẩn đáp án chữ Hán đa lựa chọn")
	void downloadHsk2TemplateAndParseWritingExcelRoundTrip() throws Exception {
		// 1. Tải file mẫu Excel HSK 2
		MvcResult dlRes = mockMvc.perform(get(HSK30_URL + "/templates/2/excel")
						.header("Authorization", "Bearer " + teacherToken))
				.andExpect(status().isOk())
				.andReturn();

		byte[] templateBytes = dlRes.getResponse().getContentAsByteArray();
		assertTrue(templateBytes.length > 1000);

		// 2. Kiểm tra 3 sheet: CauHoi_1_60 (60 dòng), KhoChung_AF (24 dòng), HuongDan
		byte[] populatedBytes;
		try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(templateBytes));
			 ByteArrayOutputStream out = new ByteArrayOutputStream()) {
			assertEquals(3, wb.getNumberOfSheets());
			Sheet qSheet = wb.getSheet("CauHoi_1_60");
			Sheet poolSheet = wb.getSheet("KhoChung_AF");
			assertEquals(60, qSheet.getLastRowNum());
			assertEquals(24, poolSheet.getLastRowNum());

			// Xác minh điểm mặc định: Nghe/Đọc = 4đ, Viết = 10đ
			assertEquals(4.0, qSheet.getRow(1).getCell(9).getNumericCellValue());
			assertEquals(4.0, qSheet.getRow(26).getCell(9).getNumericCellValue());
			assertEquals(10.0, qSheet.getRow(51).getCell(9).getNumericCellValue());
			assertEquals(10.0, qSheet.getRow(56).getCell(9).getNumericCellValue());

			// Điền Câu 16 (Nghe P4)
			Row r16 = qSheet.getRow(16);
			r16.getCell(2).setCellValue("男：明天天气怎么样？\n女：可能会下雨。\n问：明天可能怎么样？");
			r16.getCell(4).setCellValue("下雨");
			r16.getCell(5).setCellValue("下雪");
			r16.getCell(6).setCellValue("很热");
			r16.getCell(7).setCellValue("A");

			// Điền Câu 51 (Viết P1 — không có Pinyin gợi ý)
			Row r51 = qSheet.getRow(51);
			r51.getCell(2).setCellValue("儿子，（　　　）完手再吃苹果吧。");
			r51.getCell(7).setCellValue("洗");

			// Điền Câu 56 (Viết P2 — có Pinyin & đa đáp án ngăn cách bởi |)
			Row r56 = qSheet.getRow(56);
			r56.getCell(2).setCellValue("你想喝（　　　）还是喝咖啡？");
			r56.getCell(3).setCellValue("Nǐ xiǎng hē ( ______ ) háishi hē kāfēi?");
			r56.getCell(7).setCellValue("茶|绿茶");
			r56.getCell(8).setCellValue("Đồ uống phổ biến đối lập với cà phê");

			wb.write(out);
			populatedBytes = out.toByteArray();
		}

		// 3. Upload file HSK 2 lên /parse-excel và xác minh parse đúng cả MCQ lẫn Viết chữ Hán
		MockMultipartFile multipartFile = new MockMultipartFile(
				"file",
				"HSK2_test.xlsx",
				"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
				populatedBytes
		);

		mockMvc.perform(multipart(HSK30_URL + "/parse-excel")
						.file(multipartFile)
						.header("Authorization", "Bearer " + teacherToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.questions", hasSize(3)))
				.andExpect(jsonPath("$.questions[0].questionNumber", is(16)))
				.andExpect(jsonPath("$.questions[0].correctKey", is("A")))
				.andExpect(jsonPath("$.questions[0].correctText", nullValue()))
				.andExpect(jsonPath("$.questions[1].questionNumber", is(51)))
				.andExpect(jsonPath("$.questions[1].correctKey", nullValue()))
				.andExpect(jsonPath("$.questions[1].correctText", is("洗")))
				.andExpect(jsonPath("$.questions[1].pinyin", nullValue()))
				.andExpect(jsonPath("$.questions[2].questionNumber", is(56)))
				.andExpect(jsonPath("$.questions[2].correctKey", nullValue()))
				.andExpect(jsonPath("$.questions[2].correctText", is("茶|绿茶")))
				.andExpect(jsonPath("$.questions[2].pinyin", is("Nǐ xiǎng hē ( ______ ) háishi hē kāfēi?")))
				.andExpect(jsonPath("$.warnings", hasSize(0)));
	}

	@Test
	@DisplayName("Tải file mẫu Excel HSK 3 chỉ Thi viết (70 câu + 6 kho A-F) và parse chuẩn Đặt câu + đa kho formatCode#partNumber")
	void downloadHsk3TemplateAndParseMultiPoolExcelRoundTrip() throws Exception {
		MvcResult dlRes = mockMvc.perform(get(HSK30_URL + "/templates/3/excel")
						.param("includeSpeaking", "false")
						.header("Authorization", "Bearer " + teacherToken))
				.andExpect(status().isOk())
				.andReturn();

		byte[] templateBytes = dlRes.getResponse().getContentAsByteArray();
		assertTrue(templateBytes.length > 1000);

		byte[] populatedBytes;
		try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(templateBytes));
			 ByteArrayOutputStream out = new ByteArrayOutputStream()) {
			assertEquals(3, wb.getNumberOfSheets());
			Sheet qSheet = wb.getSheet("CauHoi_1_70");
			Sheet poolSheet = wb.getSheet("KhoChung_AF");
			assertEquals(70, qSheet.getLastRowNum());
			assertEquals(36, poolSheet.getLastRowNum());

			// Kiểm tra điểm chuẩn HSK 3: 3.33 (P1/P2), 3.34 (P3), 10.0 (Viết)
			assertEquals(3.33, qSheet.getRow(1).getCell(9).getNumericCellValue());
			assertEquals(3.34, qSheet.getRow(21).getCell(9).getNumericCellValue());
			assertEquals(3.34, qSheet.getRow(51).getCell(9).getNumericCellValue());
			assertEquals(10.0, qSheet.getRow(61).getCell(9).getNumericCellValue());
			assertEquals(10.0, qSheet.getRow(66).getCell(9).getNumericCellValue());

			// Xác minh đa kho A-F phân biệt bằng #partNumber
			assertEquals("LISTEN_IMAGE_MATCH#1", poolSheet.getRow(1).getCell(0).getStringCellValue());
			assertEquals("LISTEN_IMAGE_MATCH#2", poolSheet.getRow(7).getCell(0).getStringCellValue());
			assertEquals("READ_QA_MATCH#1", poolSheet.getRow(13).getCell(0).getStringCellValue());
			assertEquals("READ_WORD_BANK#4", poolSheet.getRow(31).getCell(0).getStringCellValue());

			// Điền dữ liệu mẫu cho 2 kho tranh Nghe 1A và 1B
			poolSheet.getRow(1).getCell(3).setCellValue("Đi xe đạp");
			poolSheet.getRow(1).getCell(5).setCellValue("nghe1a_A.jpg");
			poolSheet.getRow(7).getCell(3).setCellValue("Mua vé tàu");
			poolSheet.getRow(7).getCell(5).setCellValue("nghe1b_A.jpg");

			// Điền Câu 61 (Điền chữ theo Pinyin) và Câu 66 (Đặt câu với từ cho sẵn)
			Row r61 = qSheet.getRow(61);
			r61.getCell(2).setCellValue("咱们一会儿（dǎ）车回家吧。");
			r61.getCell(7).setCellValue("打");

			Row r66 = qSheet.getRow(66);
			r66.getCell(2).setCellValue("决定");
			r66.getCell(3).setCellValue("juédìng");
			r66.getCell(7).setCellValue("我决定明天去北京旅游。");

			wb.write(out);
			populatedBytes = out.toByteArray();
		}

		MockMultipartFile multipartFile = new MockMultipartFile(
				"file",
				"HSK3_test.xlsx",
				"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
				populatedBytes
		);

		mockMvc.perform(multipart(HSK30_URL + "/parse-excel")
						.file(multipartFile)
						.header("Authorization", "Bearer " + teacherToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.questions", hasSize(2)))
				.andExpect(jsonPath("$.questions[0].questionNumber", is(61)))
				.andExpect(jsonPath("$.questions[0].correctText", is("打")))
				.andExpect(jsonPath("$.questions[1].questionNumber", is(66)))
				.andExpect(jsonPath("$.questions[1].content", is("决定")))
				.andExpect(jsonPath("$.questions[1].correctText", is("我决定明天去北京旅游。")))
				.andExpect(jsonPath("$.sharedPools['LISTEN_IMAGE_MATCH#1'][0].imageFileName", is("nghe1a_A.jpg")))
				.andExpect(jsonPath("$.sharedPools['LISTEN_IMAGE_MATCH#2'][0].imageFileName", is("nghe1b_A.jpg")))
				.andExpect(jsonPath("$.warnings", hasSize(0)));
	}

	@Test
	@DisplayName("Tải file mẫu Excel HSK 3 đầy đủ 4 kỹ năng (mặc định 85 câu gồm Bài Nói Q71-85) và parse 3 dạng Bài Nói")
	void downloadHsk3FullTemplateWithSpeakingExcelRoundTrip() throws Exception {
		MvcResult dlRes = mockMvc.perform(get(HSK30_URL + "/templates/3/excel")
						.header("Authorization", "Bearer " + teacherToken))
				.andExpect(status().isOk())
				.andReturn();

		byte[] templateBytes = dlRes.getResponse().getContentAsByteArray();
		assertTrue(templateBytes.length > 1000);

		byte[] populatedBytes;
		try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(templateBytes));
			 ByteArrayOutputStream out = new ByteArrayOutputStream()) {
			assertEquals(3, wb.getNumberOfSheets());
			Sheet qSheet = wb.getSheet("CauHoi_1_85");
			assertEquals(85, qSheet.getLastRowNum());

			// Kiểm tra điểm chuẩn Bài Nói: Q71-78 (5.0), Q79-83 (6.0), Q84-85 (15.0)
			assertEquals(5.0, qSheet.getRow(71).getCell(9).getNumericCellValue());
			assertEquals(6.0, qSheet.getRow(79).getCell(9).getNumericCellValue());
			assertEquals(15.0, qSheet.getRow(84).getCell(9).getNumericCellValue());

			// Câu 71: Nghe và nhắc lại (cột 10 là Tên file Audio)
			Row r71 = qSheet.getRow(71);
			r71.getCell(2).setCellValue("今天天气非常好。");
			r71.getCell(7).setCellValue("今天天气非常好。");
			r71.getCell(10).setCellValue("71.mp3");

			// Câu 79: Nhìn tranh mô tả (tên ảnh tranh đặt ở cột ảnh A)
			Row r79 = qSheet.getRow(79);
			r79.getCell(2).setCellValue("请描述图片内容。");
			r79.getCell(7).setCellValue("两个朋友在咖啡馆聊天。|他们在喝咖啡。");
			r79.getCell(11).setCellValue("79.jpg");

			// Câu 84: Trả lời câu hỏi mở
			Row r84 = qSheet.getRow(84);
			r84.getCell(2).setCellValue("你周末一般喜欢做什么？为什么？");
			r84.getCell(7).setCellValue("我周末喜欢和朋友去公园运动，因为锻炼对身体很好。");

			wb.write(out);
			populatedBytes = out.toByteArray();
		}

		MockMultipartFile multipartFile = new MockMultipartFile(
				"file",
				"HSK3_Full85_test.xlsx",
				"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
				populatedBytes
		);

		mockMvc.perform(multipart(HSK30_URL + "/parse-excel")
						.file(multipartFile)
						.header("Authorization", "Bearer " + teacherToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.questions", hasSize(3)))
				.andExpect(jsonPath("$.questions[0].questionNumber", is(71)))
				.andExpect(jsonPath("$.questions[0].correctText", is("今天天气非常好。")))
				.andExpect(jsonPath("$.questions[0].audioFileName", is("71.mp3")))
				.andExpect(jsonPath("$.questions[1].questionNumber", is(79)))
				.andExpect(jsonPath("$.questions[1].correctText", is("两个朋友在咖啡馆聊天。|他们在喝咖啡。")))
				.andExpect(jsonPath("$.questions[1].imageAFileName", is("79.jpg")))
				.andExpect(jsonPath("$.questions[2].questionNumber", is(84)))
				.andExpect(jsonPath("$.questions[2].content", is("你周末一般喜欢做什么？为什么？")))
				.andExpect(jsonPath("$.warnings", hasSize(0)));
	}

	@Test
	@DisplayName("Tải file mẫu Excel HSK 4 (75 câu 4 kỹ năng & 70 câu chỉ Thi viết) có cột Đáp án D, tổng 400.00đ tròn và parse round-trip chuẩn")
	void downloadHsk4TemplateWith4OptionsAndParseRoundTrip() throws Exception {
		// 1. Bản HSK 4 Đầy đủ 4 kỹ năng (mặc định 75 câu · 15 cột gồm Đáp án D)
		MvcResult dlRes = mockMvc.perform(get(HSK30_URL + "/templates/4/excel")
						.header("Authorization", "Bearer " + teacherToken))
				.andExpect(status().isOk())
				.andReturn();

		byte[] populatedBytes;
		try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(dlRes.getResponse().getContentAsByteArray()));
			 ByteArrayOutputStream out = new ByteArrayOutputStream()) {
			assertEquals(3, wb.getNumberOfSheets());
			Sheet qSheet = wb.getSheet("CauHoi_1_75");
			Sheet poolSheet = wb.getSheet("KhoChung_AF");
			assertEquals(75, qSheet.getLastRowNum());
			assertEquals(12, poolSheet.getLastRowNum());
			assertEquals("Đáp án D", qSheet.getRow(0).getCell(7).getStringCellValue());

			// Kiểm tra tổng điểm tròn 100.00đ cho mỗi kỹ năng (tổng 400.00đ)
			double listeningSum = 0, readingSum = 0, writingSum = 0, speakingSum = 0;
			for (int r = 1; r <= 75; r++) {
				double pts = qSheet.getRow(r).getCell(10).getNumericCellValue();
				if (r <= 32) listeningSum += pts;
				else if (r <= 64) readingSum += pts;
				else if (r <= 70) writingSum += pts;
				else speakingSum += pts;
			}
			assertEquals(100.0, Math.round(listeningSum * 100.0) / 100.0);
			assertEquals(100.0, Math.round(readingSum * 100.0) / 100.0);
			assertEquals(100.0, Math.round(writingSum * 100.0) / 100.0);
			assertEquals(100.0, Math.round(speakingSum * 100.0) / 100.0);

			// Điền Câu 1 (4 đáp án A-D, đáp án đúng D), Câu 58 (Chọn câu điền đoạn), Câu 65 (Nhìn tranh đặt câu), Câu 70 (Đoạn văn 80 chữ), Câu 71 (Nghe kể lại)
			Row r1 = qSheet.getRow(1);
			r1.getCell(2).setCellValue("男：会议改到几点了？\n女：改到下午三点半了。");
			r1.getCell(4).setCellValue("两点");
			r1.getCell(5).setCellValue("两点半");
			r1.getCell(6).setCellValue("三点");
			r1.getCell(7).setCellValue("三点半");
			r1.getCell(8).setCellValue("D");
			r1.getCell(11).setCellValue("1.mp3");

			Row r65 = qSheet.getRow(65);
			r65.getCell(2).setCellValue("坚持");
			r65.getCell(8).setCellValue("虽然下雨了，他仍然坚持跑步。");
			r65.getCell(12).setCellValue("65.jpg");

			Row r70 = qSheet.getRow(70);
			r70.getCell(2).setCellValue("请以“一次难忘的旅行”为题，写一段不少于80字的短文。");
			r70.getCell(8).setCellValue("去年夏天我和朋友去桂林旅行，那是一次非常难忘的经历。");

			Row r71 = qSheet.getRow(71);
			r71.getCell(2).setCellValue("王经理因为航班延误，所以会议改到了明天。");
			r71.getCell(8).setCellValue("王经理因为航班延误，所以会议改到了明天。");
			r71.getCell(11).setCellValue("71.mp3");

			wb.write(out);
			populatedBytes = out.toByteArray();
		}

		MockMultipartFile multipartFile = new MockMultipartFile(
				"file",
				"HSK4_Full75_test.xlsx",
				"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
				populatedBytes
		);

		mockMvc.perform(multipart(HSK30_URL + "/parse-excel")
						.file(multipartFile)
						.header("Authorization", "Bearer " + teacherToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.questions", hasSize(4)))
				.andExpect(jsonPath("$.questions[0].questionNumber", is(1)))
				.andExpect(jsonPath("$.questions[0].optionD", is("三点半")))
				.andExpect(jsonPath("$.questions[0].correctKey", is("D")))
				.andExpect(jsonPath("$.questions[0].audioFileName", is("1.mp3")))
				.andExpect(jsonPath("$.questions[1].questionNumber", is(65)))
				.andExpect(jsonPath("$.questions[1].content", is("坚持")))
				.andExpect(jsonPath("$.questions[1].imageAFileName", is("65.jpg")))
				.andExpect(jsonPath("$.questions[2].questionNumber", is(70)))
				.andExpect(jsonPath("$.questions[3].questionNumber", is(71)))
				.andExpect(jsonPath("$.questions[3].audioFileName", is("71.mp3")))
				.andExpect(jsonPath("$.warnings", hasSize(0)));

		// 2. Xác minh bản HSK 4 Chỉ Thi viết (?includeSpeaking=false -> CauHoi_1_70, 70 câu)
		MvcResult dlWritten = mockMvc.perform(get(HSK30_URL + "/templates/4/excel")
						.param("includeSpeaking", "false")
						.header("Authorization", "Bearer " + teacherToken))
				.andExpect(status().isOk())
				.andReturn();
		try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(dlWritten.getResponse().getContentAsByteArray()))) {
			Sheet qSheet = wb.getSheet("CauHoi_1_70");
			assertEquals(70, qSheet.getLastRowNum());
		}
	}
}
