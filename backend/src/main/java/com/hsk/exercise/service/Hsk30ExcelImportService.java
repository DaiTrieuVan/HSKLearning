package com.hsk.exercise.service;

import com.hsk.common.api.ApiErrorCode;
import com.hsk.common.api.ApiException;
import com.hsk.exercise.dto.hsk30.Hsk30ExcelImportPreviewDto;
import com.hsk.exercise.dto.hsk30.Hsk30ExcelImportPreviewDto.ParsedQuestionRow;
import com.hsk.exercise.dto.hsk30.Hsk30ExcelImportPreviewDto.ParsedSharedOptionRow;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.apache.poi.ss.usermodel.BorderStyle;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.FillPatternType;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.HorizontalAlignment;
import org.apache.poi.ss.usermodel.IndexedColors;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.VerticalAlignment;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/**
 * Dịch vụ sinh file mẫu Excel (.xlsx) và đọc/parse nội dung nhập nhanh đề thi chuẩn HSK 3.0.
 */
@Service
public class Hsk30ExcelImportService {

	private static final long MAX_EXCEL_BYTES = 10L * 1024 * 1024; // 10 MB
	private static final String SHEET_QUESTIONS_HSK1 = "CauHoi_1_40";
	private static final String SHEET_QUESTIONS_HSK2 = "CauHoi_1_60";
	private static final String SHEET_QUESTIONS_HSK3 = "CauHoi_1_70";
	private static final String SHEET_QUESTIONS_HSK4_FULL = "CauHoi_1_75";
	private static final String SHEET_QUESTIONS_HSK3_FULL = "CauHoi_1_85";
	private static final String SHEET_SHARED_POOLS = "KhoChung_AF";
	private static final String SHEET_GUIDE = "HuongDan";

	private static final Set<String> VALID_POOL_FORMATS = Set.of(
			"LISTEN_IMAGE_MATCH",
			"READ_IMAGE_MATCH",
			"READ_QA_MATCH",
			"READ_WORD_BANK"
	);

	/**
	 * Sinh file mẫu Excel (.xlsx) chuẩn HSK 1 hoặc HSK 2 (3.0) gồm 3 sheet:
	 * 1. CauHoi_1_40 (HSK 1) hoặc CauHoi_1_60 (HSK 2)
	 * 2. KhoChung_AF (sẵn 24 dòng cho 4 kho chung A–F)
	 * 3. HuongDan (quy ước đặt tên file ảnh, audio & cách nhập phần Viết)
	 */
	public byte[] generateExcelTemplate(int hskLevel) {
		return generateExcelTemplate(hskLevel, true);
	}

	public byte[] generateExcelTemplate(int hskLevel, boolean includeSpeaking) {
		HskExamTemplateBlueprint.ExamBlueprint blueprint = HskExamTemplateBlueprint.findByLevel(hskLevel, includeSpeaking)
				.orElseThrow(() -> new ApiException(
						ApiErrorCode.VALIDATION_FAILED,
						"Hiện hệ thống mới hỗ trợ file mẫu Excel chuẩn HSK 1, HSK 2, HSK 3 và HSK 4 (Bản 3.0)."
				));

		int totalQuestions = blueprint.totalQuestions();
		boolean hasWriting = blueprint.sections().stream()
				.flatMap(sec -> sec.parts().stream())
				.anyMatch(p -> HskExamTemplateBlueprint.isWritingFormat(p.formatCode()));
		boolean hasSpeaking = blueprint.sections().stream()
				.flatMap(sec -> sec.parts().stream())
				.anyMatch(p -> HskExamTemplateBlueprint.isSpeakingFormat(p.formatCode()));
		boolean hasFourOptions = blueprint.sections().stream()
				.flatMap(sec -> sec.parts().stream())
				.anyMatch(p -> p.optionCount() >= 4);

		try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
			CellStyle headerStyle = buildHeaderStyle(wb);
			CellStyle subRowStyle = buildDataStyle(wb, false);
			CellStyle wrapStyle = buildDataStyle(wb, true);
			CellStyle centerStyle = buildCenterStyle(wb);

			// ==================== SHEET 1: CauHoi_1_N ====================
			Sheet qSheet = wb.createSheet("CauHoi_1_" + totalQuestions);
			String[] qHeaders = hasFourOptions
					? new String[]{
							"STT",
							"Phần thi",
							"Nội dung / Băng nghe",
							"Pinyin",
							"Đáp án A",
							"Đáp án B",
							"Đáp án C",
							"Đáp án D",
							hasWriting ? "Đáp án đúng (A-F / Chữ Hán)" : "Đáp án đúng (A-F)",
							"Giải thích",
							"Điểm",
							"File Audio (tùy chọn)",
							"Ảnh A (tùy chọn)",
							"Ảnh B (tùy chọn)",
							"Ảnh C (tùy chọn)"
					}
					: new String[]{
							"STT",
							"Phần thi",
							"Nội dung / Băng nghe",
							"Pinyin",
							"Đáp án A",
							"Đáp án B",
							"Đáp án C",
							hasWriting ? "Đáp án đúng (A-F / Chữ Hán)" : "Đáp án đúng (A-F)",
							"Giải thích",
							"Điểm",
							"File Audio (tùy chọn)",
							"Ảnh A (tùy chọn)",
							"Ảnh B (tùy chọn)",
							"Ảnh C (tùy chọn)"
					};
			int pointsColIdx = hasFourOptions ? 10 : 9;
			int explColIdx = hasFourOptions ? 9 : 8;
			Row qHeaderRow = qSheet.createRow(0);
			qHeaderRow.setHeightInPoints(26);
			for (int i = 0; i < qHeaders.length; i++) {
				Cell c = qHeaderRow.createCell(i);
				c.setCellValue(qHeaders[i]);
				c.setCellStyle(headerStyle);
			}

			int rowNum = 1;
			for (HskExamTemplateBlueprint.SectionBlueprint secBp : blueprint.sections()) {
				for (HskExamTemplateBlueprint.PartBlueprint partBp : secBp.parts()) {
					String partLabel = resolvePartShortLabel(secBp, partBp);
					for (int i = 0; i < partBp.questionCount(); i++) {
						int qNum = partBp.startQuestionNumber() + i;
						double pts = partBp.pointsForIndex(i).doubleValue();
						Row r = qSheet.createRow(rowNum++);
						r.setHeightInPoints(24);
						Cell c0 = r.createCell(0);
						c0.setCellValue(qNum);
						c0.setCellStyle(centerStyle);

						Cell c1 = r.createCell(1);
						c1.setCellValue(partLabel);
						c1.setCellStyle(subRowStyle);

						for (int col = 2; col < pointsColIdx; col++) {
							Cell cell = r.createCell(col);
							cell.setCellStyle(col == 2 || col == 3 || col == explColIdx ? wrapStyle : subRowStyle);
						}

						Cell cPoints = r.createCell(pointsColIdx);
						cPoints.setCellValue(pts);
						cPoints.setCellStyle(centerStyle);

						for (int col = pointsColIdx + 1; col < qHeaders.length; col++) {
							Cell cell = r.createCell(col);
							cell.setCellStyle(subRowStyle);
						}
					}
				}
			}

			int[] qColWidths = hasFourOptions
					? new int[]{8, 30, 42, 28, 22, 22, 22, 22, 24, 30, 10, 22, 18, 18, 18}
					: new int[]{8, 30, 42, 28, 20, 20, 20, 24, 30, 10, 22, 18, 18, 18};
			for (int i = 0; i < qColWidths.length; i++) {
				qSheet.setColumnWidth(i, qColWidths[i] * 256);
			}
			qSheet.createFreezePane(0, 1);

			// ==================== SHEET 2: KhoChung_AF ====================
			Sheet poolSheet = wb.createSheet(SHEET_SHARED_POOLS);
			String[] poolHeaders = {
					"Mã phần (không sửa)",
					"Tên phần",
					"Nhãn (A-F)",
					"Nội dung / Mô tả",
					"Pinyin (tùy chọn)",
					"File Ảnh (tùy chọn)"
			};
			Row pHeaderRow = poolSheet.createRow(0);
			pHeaderRow.setHeightInPoints(26);
			for (int i = 0; i < poolHeaders.length; i++) {
				Cell c = pHeaderRow.createCell(i);
				c.setCellValue(poolHeaders[i]);
				c.setCellStyle(headerStyle);
			}

			Map<String, Integer> poolFormatCounts = new LinkedHashMap<>();
			for (HskExamTemplateBlueprint.SectionBlueprint secBp : blueprint.sections()) {
				for (HskExamTemplateBlueprint.PartBlueprint partBp : secBp.parts()) {
					if (partBp.sharedPoolSize() > 0) {
						poolFormatCounts.merge(partBp.formatCode(), 1, Integer::sum);
					}
				}
			}

			String[] keys = {"A", "B", "C", "D", "E", "F"};
			int pRowIdx = 1;
			for (HskExamTemplateBlueprint.SectionBlueprint secBp : blueprint.sections()) {
				for (HskExamTemplateBlueprint.PartBlueprint partBp : secBp.parts()) {
					if (partBp.sharedPoolSize() <= 0) continue;
					String poolLabel = resolvePoolDisplayName(secBp, partBp);
					String poolCode = poolFormatCounts.getOrDefault(partBp.formatCode(), 1) > 1
							? partBp.formatCode() + "#" + partBp.partNumber()
							: partBp.formatCode();
					int poolCount = Math.min(partBp.sharedPoolSize(), keys.length);
					for (int k = 0; k < poolCount; k++) {
						Row r = poolSheet.createRow(pRowIdx++);
						r.setHeightInPoints(22);

						Cell c0 = r.createCell(0);
						c0.setCellValue(poolCode);
						c0.setCellStyle(subRowStyle);

						Cell c1 = r.createCell(1);
						c1.setCellValue(poolLabel);
						c1.setCellStyle(subRowStyle);

						Cell c2 = r.createCell(2);
						c2.setCellValue(keys[k]);
						c2.setCellStyle(centerStyle);

						Cell c3 = r.createCell(3);
						c3.setCellStyle(wrapStyle);

						Cell c4 = r.createCell(4);
						c4.setCellStyle(subRowStyle);

						Cell c5 = r.createCell(5);
						c5.setCellStyle(subRowStyle);
					}
				}
			}

			int[] pColWidths = {24, 38, 12, 40, 26, 22};
			for (int i = 0; i < pColWidths.length; i++) {
				poolSheet.setColumnWidth(i, pColWidths[i] * 256);
			}
			poolSheet.createFreezePane(0, 1);

			// ==================== SHEET 3: HuongDan ====================
			Sheet guideSheet = wb.createSheet(SHEET_GUIDE);
			List<String[]> guideRows = new ArrayList<>();
			guideRows.add(new String[]{"HƯỚNG DẪN NHẬP NHANH ĐỀ THI HSK " + hskLevel + " (CHUẨN 3.0)", ""});
			int listeningCount = blueprint.sections().stream()
					.filter(s -> s.name().contains("Nghe"))
					.flatMap(s -> s.parts().stream())
					.mapToInt(HskExamTemplateBlueprint.PartBlueprint::questionCount)
					.sum();
			guideRows.add(new String[]{
					"1. Đặt tên file Audio (Câu 1–" + listeningCount + ")",
					"Đặt tên: 1.mp3 .. " + listeningCount + ".mp3 (hoặc q1.mp3, cau1.mp3, audio/1.mp3). Hỗ trợ .mp3, .wav, .ogg, .m4a."
			});
			if (hskLevel == 4) {
				guideRows.add(new String[]{
						"2. Định dạng 4 lựa chọn A/B/C/D (Nghe 1–32 & Đọc 43–64)",
						"HSK 4 dùng 4 phương án A, B, C, D. Điền đầy đủ 4 cột 'Đáp án A' đến 'Đáp án D' và chọn A/B/C/D ở cột 'Đáp án đúng'. Câu 58–64 (Chọn câu điền đoạn văn) có thể nhập đoạn văn chung trong Studio."
				});
				guideRows.add(new String[]{
						"3. Nhập Phần Viết HSK 4 (Câu 65–70)",
						"Câu 65–69 (Nhìn tranh đặt câu với từ cho sẵn): cột 'Nội dung' nhập từ cho sẵn (VD: 坚持), cột 'Ảnh A' nhập tên ảnh tranh (65.jpg..69.jpg), cột 'Đáp án đúng' nhập câu mẫu mô tả tranh cho AI chấm. Câu 70 (Viết đoạn văn ≥ 80 chữ): cột 'Nội dung' nhập chủ đề bài viết, cột 'Đáp án đúng' nhập bài mẫu / dàn ý chấm."
				});
				if (hasSpeaking) {
					guideRows.add(new String[]{
							"4. Nhập Bài Nói cấp 4 (Câu 71–75)",
							"Câu 71–72 (Nghe & kể lại): điền audio 71.mp3..72.mp3 và nhập văn bản gốc đoạn nghe vào cột 'Đáp án đúng' để AI chấm ý chính. Câu 73 (Nhìn tranh nói): điền ảnh 73.jpg vào cột 'Ảnh A' và mô tả mẫu vào cột 'Đáp án đúng'. Câu 74–75 (Trả lời câu hỏi mở): nhập câu hỏi vào cột 'Nội dung' và gợi ý đáp án vào cột 'Đáp án đúng'."
					});
				}
				guideRows.add(new String[]{
						(hasSpeaking ? "5" : "4") + ". Nhập cả bộ trong 1 lần bấm",
						"Đặt file Excel này CÙNG THƯ MỤC với các file ảnh & audio, sau đó bấm 'Nhập nhanh (Thư mục / Excel)' trong Studio và chọn thư mục đó!"
				});
			} else if (hskLevel == 3) {
				guideRows.add(new String[]{
						"2. Đặt tên Kho 6 tranh Nghe Phần 1A (Câu 1–5) & 1B (Câu 6–10)",
						"Nhóm 1A: nghe1a_A.jpg .. nghe1a_F.jpg (hoặc l1a_A.png). Nhóm 1B: nghe1b_A.jpg .. nghe1b_F.jpg (hoặc l1b_A.png). Hoặc điền thẳng tên file vào cột 'File Ảnh' ở sheet KhoChung_AF."
				});
				guideRows.add(new String[]{
						"3. Nhập Phần Viết HSK 3 (Câu 61–70)",
						"Câu 61–65 (Điền chữ theo Pinyin): cột 'Nội dung' nhập câu có Pinyin gợi ý VD: 咱们一会儿（dǎ）车回家吧。, cột 'Đáp án đúng' nhập chữ Hán (VD: 打). Câu 66–70 (Đặt câu với từ cho sẵn): cột 'Nội dung' nhập từ cho sẵn (VD: 决定), cột 'Đáp án đúng' nhập câu mẫu tham khảo cho AI chấm điểm thành phần (VD: 我决定明天去北京旅游。)."
				});
				if (hasSpeaking) {
					guideRows.add(new String[]{
							"4. Nhập Bài Nói cấp 3 (Câu 71–85)",
							"Câu 71–78 (Nghe & nhắc lại): điền audio 71.mp3..78.mp3 và nhập câu mẫu chữ Hán vào cột 'Đáp án đúng'. Câu 79–83 (Nhìn tranh nói): điền tên ảnh vào cột 'Ảnh A' (hoặc đặt tên 79.jpg..83.jpg) và nhập mô tả cảnh tranh / câu mẫu vào cột 'Đáp án đúng' để AI chấm. Câu 84–85 (Trả lời câu hỏi mở): nhập câu hỏi vào cột 'Nội dung' và gợi ý đáp án vào cột 'Đáp án đúng'."
					});
				}
				guideRows.add(new String[]{
						(hasSpeaking ? "5" : "4") + ". Nhập cả bộ trong 1 lần bấm",
						"Đặt file Excel này CÙNG THƯ MỤC với các file ảnh & audio, sau đó bấm 'Nhập nhanh (Thư mục / Excel)' trong Studio và chọn thư mục đó!"
				});
				guideRows.add(new String[]{
						(hasSpeaking ? "6" : "5") + ". Xuống dòng cho hội thoại",
						"Trong ô Nội dung, nhấn Alt + Enter để xuống dòng giữa các lượt thoại 男 / 女 / 问."
				});
			} else {
				guideRows.add(new String[]{
						"2. Đặt tên Ảnh đáp án Nghe Phần 1 (Câu 1–5)",
						"Đặt tên: 1A.jpg, 1B.jpg, 1C.jpg .. 5C.png (hoặc q1_a.jpg, p1/1A.png)."
				});
				guideRows.add(new String[]{
						"3. Đặt tên Kho 6 tranh Nghe Phần 3 (A–F)",
						"Đặt tên: nghe3_A.jpg .. nghe3_F.jpg (hoặc l3_A.png, thư mục con nghe3/A.jpg)."
				});
				guideRows.add(new String[]{
						"4. Đặt tên Kho 6 tranh Đọc Phần 1 (A–F)",
						"Đặt tên: doc1_A.jpg .. doc1_F.jpg (hoặc r1_A.png, thư mục con doc1/A.jpg)."
				});
				if (hasWriting) {
					guideRows.add(new String[]{
							"5. Nhập câu hỏi Phần Viết (Câu 51–60)",
							"Cột 'Nội dung' nhập câu chữ Hán có chỗ trống （　　　）. Cột 'Pinyin' là tùy chọn (có thể nhập VD: Nǐ xiǎng hē ( ______ ) háishi hē kāfēi? hoặc bỏ trống). Cột 'Đáp án đúng' nhập chữ Hán (VD: 茶; nhiều đáp án ngăn cách bởi | như 茶|绿茶). Để trống cột Đáp án A/B/C."
					});
				}
				guideRows.add(new String[]{
						(hasWriting ? "6" : "5") + ". Nhập cả bộ trong 1 lần bấm",
						"Đặt file Excel này CÙNG THƯ MỤC với các file ảnh & audio, sau đó bấm 'Nhập nhanh (Thư mục / Excel)' trong Studio và chọn thư mục đó!"
				});
				guideRows.add(new String[]{
						(hasWriting ? "7" : "6") + ". Xuống dòng cho hội thoại",
						"Trong ô Nội dung, nhấn Alt + Enter để xuống dòng giữa các lượt thoại 男 / 女 / 问."
				});
			}

			for (int i = 0; i < guideRows.size(); i++) {
				Row r = guideSheet.createRow(i);
				r.setHeightInPoints(i == 0 ? 28 : 30);
				Cell c0 = r.createCell(0);
				c0.setCellValue(guideRows.get(i)[0]);
				c0.setCellStyle(i == 0 ? headerStyle : subRowStyle);

				Cell c1 = r.createCell(1);
				c1.setCellValue(guideRows.get(i)[1]);
				c1.setCellStyle(i == 0 ? headerStyle : wrapStyle);
			}
			guideSheet.setColumnWidth(0, 42 * 256);
			guideSheet.setColumnWidth(1, 92 * 256);

			wb.write(out);
			return out.toByteArray();
		} catch (IOException ex) {
			throw new ApiException(ApiErrorCode.INTERNAL_ERROR, "Không thể tạo file mẫu Excel HSK 3.0");
		}
	}

	/**
	 * Phân tích file Excel (.xlsx) người dùng tải lên để xem trước và điền tự động vào Studio.
	 */
	public Hsk30ExcelImportPreviewDto parseExcelFile(MultipartFile file) {
		if (file == null || file.isEmpty()) {
			throw new ApiException(ApiErrorCode.VALIDATION_FAILED, "Vui lòng chọn tệp Excel (.xlsx) hợp lệ");
		}
		if (file.getSize() > MAX_EXCEL_BYTES) {
			throw new ApiException(ApiErrorCode.VALIDATION_FAILED, "Tệp Excel không được vượt quá 10MB");
		}
		String filename = file.getOriginalFilename() != null ? file.getOriginalFilename().toLowerCase(Locale.ROOT) : "";
		if (!filename.endsWith(".xlsx")) {
			throw new ApiException(ApiErrorCode.VALIDATION_FAILED, "Chỉ hỗ trợ định dạng Excel .xlsx");
		}

		DataFormatter formatter = new DataFormatter(Locale.ROOT);
		List<ParsedQuestionRow> questions = new ArrayList<>();
		Map<String, List<ParsedSharedOptionRow>> sharedPools = new LinkedHashMap<>();
		List<String> warnings = new ArrayList<>();

		try (InputStream is = file.getInputStream(); XSSFWorkbook wb = new XSSFWorkbook(is)) {
			// 1. Parse Sheet Câu hỏi (tìm theo tên HSK 3 Full / HSK 4 Full / HSK 3-4 Written / HSK 2 / HSK 1 hoặc sheet đầu tiên)
			Sheet qSheet = wb.getSheet(SHEET_QUESTIONS_HSK3_FULL);
			if (qSheet == null) {
				qSheet = wb.getSheet(SHEET_QUESTIONS_HSK4_FULL);
			}
			if (qSheet == null) {
				qSheet = wb.getSheet(SHEET_QUESTIONS_HSK3);
			}
			if (qSheet == null) {
				qSheet = wb.getSheet(SHEET_QUESTIONS_HSK2);
			}
			if (qSheet == null) {
				qSheet = wb.getSheet(SHEET_QUESTIONS_HSK1);
			}
			if (qSheet == null && wb.getNumberOfSheets() > 0) {
				qSheet = wb.getSheetAt(0);
			}
			if (qSheet != null) {
				// Tự động nhận diện file 15 cột (có cột 'Đáp án D' ở vị trí 7 cho HSK 4) vs file 14 cột truyền thống (HSK 1–3)
				Row headerRow = qSheet.getRow(0);
				String col7Header = headerRow != null ? readCell(headerRow, 7, formatter).toLowerCase(Locale.ROOT) : "";
				boolean hasOptionDColumn = col7Header.contains("đáp án d") || col7Header.equals("d");
				int offset = hasOptionDColumn ? 1 : 0;
				int totalCols = 14 + offset;

				int lastRow = qSheet.getLastRowNum();
				for (int rowIdx = 1; rowIdx <= lastRow; rowIdx++) {
					Row row = qSheet.getRow(rowIdx);
					if (row == null || isRowCompletelyBlank(row, formatter, totalCols)) {
						continue;
					}

					String rawNum = readCell(row, 0, formatter);
					Integer qNum = parsePositiveInt(rawNum);
					if (qNum == null) {
						warnings.add("Sheet Câu hỏi dòng " + (rowIdx + 1) + ": cột STT không hợp lệ ('" + rawNum + "'), đã bỏ qua.");
						continue;
					}

					String partLabel = readCell(row, 1, formatter);
					String content = readCellPreserveLineBreaks(row, 2, formatter);
					String pinyin = readCellPreserveLineBreaks(row, 3, formatter);
					String optA = readCell(row, 4, formatter);
					String optB = readCell(row, 5, formatter);
					String optC = readCell(row, 6, formatter);
					String optD = hasOptionDColumn ? readCell(row, 7, formatter) : "";
					String rawAnswer = readCell(row, 7 + offset, formatter);
					String correctKey = normalizeAnswerKey(rawAnswer);
					String correctText = (correctKey == null && !isBlank(rawAnswer)) ? rawAnswer.trim() : null;
					String explanation = readCellPreserveLineBreaks(row, 8 + offset, formatter);
					BigDecimal points = parsePositiveDecimal(readCell(row, 9 + offset, formatter));
					String audioFile = readCell(row, 10 + offset, formatter);
					String imgA = readCell(row, 11 + offset, formatter);
					String imgB = readCell(row, 12 + offset, formatter);
					String imgC = readCell(row, 13 + offset, formatter);

					// Chỉ thêm dòng nếu người dùng có điền ít nhất 1 trường dữ liệu thực tế
					boolean hasAnyData = !isBlank(content) || !isBlank(pinyin)
							|| !isBlank(optA) || !isBlank(optB) || !isBlank(optC) || !isBlank(optD)
							|| !isBlank(correctKey) || !isBlank(correctText) || !isBlank(explanation)
							|| !isBlank(audioFile) || !isBlank(imgA) || !isBlank(imgB) || !isBlank(imgC);
					if (!hasAnyData) {
						continue;
					}

					questions.add(new ParsedQuestionRow(
							qNum,
							trimToNull(partLabel),
							trimToNull(content),
							trimToNull(pinyin),
							trimToNull(optA),
							trimToNull(optB),
							trimToNull(optC),
							trimToNull(optD),
							correctKey,
							correctText,
							trimToNull(explanation),
							points,
							trimToNull(audioFile),
							trimToNull(imgA),
							trimToNull(imgB),
							trimToNull(imgC)
					));
				}
			}

			// 2. Parse Sheet Kho chung A–F
			Sheet poolSheet = wb.getSheet(SHEET_SHARED_POOLS);
			if (poolSheet == null && wb.getNumberOfSheets() > 1) {
				poolSheet = wb.getSheetAt(1);
			}
			if (poolSheet != null) {
				int lastRow = poolSheet.getLastRowNum();
				for (int rowIdx = 1; rowIdx <= lastRow; rowIdx++) {
					Row row = poolSheet.getRow(rowIdx);
					if (row == null || isRowCompletelyBlank(row, formatter, 6)) {
						continue;
					}

					String rawPoolCode = readCell(row, 0, formatter).toUpperCase(Locale.ROOT);
					String baseFormatCode = rawPoolCode.contains("#")
							? rawPoolCode.substring(0, rawPoolCode.indexOf('#')).trim()
							: rawPoolCode;
					if (!VALID_POOL_FORMATS.contains(baseFormatCode)) {
						if (!rawPoolCode.isBlank()) {
							warnings.add("Sheet KhoChung_AF dòng " + (rowIdx + 1) + ": Mã phần không hợp lệ ('" + rawPoolCode + "').");
						}
						continue;
					}
					String key = normalizeAnswerKey(readCell(row, 2, formatter));
					if (key == null) {
						warnings.add("Sheet KhoChung_AF dòng " + (rowIdx + 1) + ": Nhãn A–F không hợp lệ.");
						continue;
					}

					String content = readCellPreserveLineBreaks(row, 3, formatter);
					String pinyin = readCell(row, 4, formatter);
					String imageFileName = readCell(row, 5, formatter);

					if (isBlank(content) && isBlank(pinyin) && isBlank(imageFileName)) {
						continue;
					}

					sharedPools
							.computeIfAbsent(rawPoolCode, k -> new ArrayList<>())
							.add(new ParsedSharedOptionRow(
									rawPoolCode,
									key,
									trimToNull(content),
									trimToNull(pinyin),
									trimToNull(imageFileName)
							));
				}
			}

			return new Hsk30ExcelImportPreviewDto(questions, sharedPools, warnings);
		} catch (ApiException ex) {
			throw ex;
		} catch (Exception ex) {
			throw new ApiException(ApiErrorCode.VALIDATION_FAILED, "Không thể đọc tệp Excel. Vui lòng kiểm tra đúng định dạng .xlsx từ file mẫu.");
		}
	}

	private String resolvePartShortLabel(
			HskExamTemplateBlueprint.SectionBlueprint secBp,
			HskExamTemplateBlueprint.PartBlueprint partBp
	) {
		return switch (partBp.formatCode()) {
			case "LISTEN_IMAGE_3" -> "Nghe P1 (Chọn 1/3 tranh)";
			case "LISTEN_MCQ_3" -> "Nghe P2 (Chọn câu đáp A/B/C)";
			case HskExamTemplateBlueprint.FORMAT_LISTEN_MCQ_4 -> "Nghe P1 (Chọn 1/4 đáp án A–D)";
			case "LISTEN_IMAGE_MATCH" -> "Nghe P3 (Ghép 6 tranh A–F)";
			case "LISTEN_COMPREHENSION" -> partBp.optionCount() >= 4 ? "Nghe P2 (Đoạn dài A–D)" : "Nghe P4 (Đoạn ngắn A/B/C)";
			case "READ_IMAGE_MATCH" -> "Đọc P1 (Ghép 6 tranh A–F)";
			case "READ_QA_MATCH" -> "Đọc P2 (Ghép hỏi–đáp A–F)";
			case "READ_WORD_BANK" -> "Đọc P3 (Điền từ kho A–F)";
			case "READ_COMPREHENSION" -> partBp.optionCount() >= 4 ? "Đọc P2 (Đọc đoạn A–D)" : "Đọc P4 (Đọc hiểu A/B/C)";
			case HskExamTemplateBlueprint.FORMAT_READ_SENTENCE_INSERT -> "Đọc P3 (Chọn câu điền đoạn A–D)";
			case HskExamTemplateBlueprint.FORMAT_WRITE_HANZI_FILL -> "Viết P1 (Điền chữ Hán)";
			case HskExamTemplateBlueprint.FORMAT_WRITE_HANZI_CONTEXT -> "Viết P2 (Chữ Hán theo Pinyin & ngữ cảnh)";
			case HskExamTemplateBlueprint.FORMAT_WRITE_SENTENCE_MAKE -> "Viết P2 (Đặt câu với từ cho sẵn)";
			case HskExamTemplateBlueprint.FORMAT_WRITE_PICTURE_SENTENCE -> "Viết P1 (Nhìn tranh đặt câu)";
			case HskExamTemplateBlueprint.FORMAT_WRITE_SHORT_ESSAY -> "Viết P2 (Viết đoạn văn ≥ 80 chữ)";
			case HskExamTemplateBlueprint.FORMAT_SPEAK_REPEAT -> "Nói P1 (Nghe & nhắc lại)";
			case HskExamTemplateBlueprint.FORMAT_SPEAK_RETELL -> "Nói P1 (Nghe & kể lại)";
			case HskExamTemplateBlueprint.FORMAT_SPEAK_PICTURE_DESC -> "Nói P2 (Nhìn tranh nói)";
			case HskExamTemplateBlueprint.FORMAT_SPEAK_OPEN_RESPONSE -> "Nói P3 (Trả lời câu hỏi mở)";
			default -> secBp.name() + " P" + partBp.partNumber();
		};
	}

	private String resolvePoolDisplayName(
			HskExamTemplateBlueprint.SectionBlueprint secBp,
			HskExamTemplateBlueprint.PartBlueprint partBp
	) {
		int start = partBp.startQuestionNumber();
		int end = start + partBp.questionCount() - 1;
		String skillShort = secBp.name().contains("Nghe") ? "Nghe" : "Đọc";
		String poolDesc = switch (partBp.formatCode()) {
			case "LISTEN_IMAGE_MATCH", "READ_IMAGE_MATCH" -> "6 tranh A–F";
			case "READ_QA_MATCH" -> "6 câu trả lời A–F";
			case "READ_WORD_BANK" -> "6 từ vựng A–F";
			default -> "Kho chung A–F";
		};
		return skillShort + " Phần " + partBp.partNumber() + " (Câu " + start + "–" + end + ") · " + poolDesc;
	}

	private boolean isRowCompletelyBlank(Row row, DataFormatter formatter, int maxCols) {
		for (int c = 0; c < maxCols; c++) {
			if (!readCell(row, c, formatter).isBlank()) {
				return false;
			}
		}
		return true;
	}

	private String readCell(Row row, int colIdx, DataFormatter formatter) {
		Cell cell = row.getCell(colIdx);
		if (cell == null) return "";
		String val = formatter.formatCellValue(cell);
		return val != null ? val.trim() : "";
	}

	private String readCellPreserveLineBreaks(Row row, int colIdx, DataFormatter formatter) {
		Cell cell = row.getCell(colIdx);
		if (cell == null) return "";
		String val = formatter.formatCellValue(cell);
		if (val == null) return "";
		return val.replace("\r\n", "\n").replace("\r", "\n").trim();
	}

	private Integer parsePositiveInt(String raw) {
		if (raw == null || raw.isBlank()) return null;
		try {
			int n = (int) Double.parseDouble(raw.trim());
			return n > 0 ? n : null;
		} catch (NumberFormatException ex) {
			return null;
		}
	}

	private BigDecimal parsePositiveDecimal(String raw) {
		if (raw == null || raw.isBlank()) return null;
		try {
			BigDecimal bd = new BigDecimal(raw.trim().replace(',', '.'));
			return bd.compareTo(BigDecimal.ZERO) > 0 ? bd.setScale(2, RoundingMode.HALF_UP) : null;
		} catch (NumberFormatException ex) {
			return null;
		}
	}

	private String normalizeAnswerKey(String raw) {
		if (raw == null || raw.isBlank()) return null;
		String cleaned = raw.trim().toUpperCase(Locale.ROOT);
		if (cleaned.length() == 1 && cleaned.charAt(0) >= 'A' && cleaned.charAt(0) <= 'F') {
			return cleaned;
		}
		return null;
	}

	private boolean isBlank(String value) {
		return value == null || value.isBlank();
	}

	private String trimToNull(String value) {
		if (value == null) return null;
		String trimmed = value.trim();
		return trimmed.isEmpty() ? null : trimmed;
	}

	private CellStyle buildHeaderStyle(XSSFWorkbook wb) {
		CellStyle style = wb.createCellStyle();
		Font font = wb.createFont();
		font.setBold(true);
		font.setColor(IndexedColors.WHITE.getIndex());
		font.setFontHeightInPoints((short) 11);
		style.setFont(font);
		style.setFillForegroundColor(IndexedColors.SEA_GREEN.getIndex());
		style.setFillPattern(FillPatternType.SOLID_FOREGROUND);
		style.setAlignment(HorizontalAlignment.CENTER);
		style.setVerticalAlignment(VerticalAlignment.CENTER);
		style.setWrapText(true);
		applyThinBorders(style);
		return style;
	}

	private CellStyle buildDataStyle(XSSFWorkbook wb, boolean wrap) {
		CellStyle style = wb.createCellStyle();
		style.setVerticalAlignment(VerticalAlignment.CENTER);
		style.setWrapText(wrap);
		applyThinBorders(style);
		return style;
	}

	private CellStyle buildCenterStyle(XSSFWorkbook wb) {
		CellStyle style = buildDataStyle(wb, false);
		style.setAlignment(HorizontalAlignment.CENTER);
		return style;
	}

	private void applyThinBorders(CellStyle style) {
		style.setBorderTop(BorderStyle.THIN);
		style.setBorderBottom(BorderStyle.THIN);
		style.setBorderLeft(BorderStyle.THIN);
		style.setBorderRight(BorderStyle.THIN);
		style.setTopBorderColor(IndexedColors.GREY_25_PERCENT.getIndex());
		style.setBottomBorderColor(IndexedColors.GREY_25_PERCENT.getIndex());
		style.setLeftBorderColor(IndexedColors.GREY_25_PERCENT.getIndex());
		style.setRightBorderColor(IndexedColors.GREY_25_PERCENT.getIndex());
	}
}
