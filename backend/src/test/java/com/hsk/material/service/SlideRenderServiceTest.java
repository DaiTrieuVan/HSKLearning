package com.hsk.material.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.awt.Color;
import java.awt.Rectangle;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import org.apache.poi.sl.usermodel.PictureData;
import org.apache.poi.sl.usermodel.ShapeType;
import org.apache.poi.xslf.usermodel.XMLSlideShow;
import org.apache.poi.xslf.usermodel.XSLFAutoShape;
import org.apache.poi.xslf.usermodel.XSLFPictureData;
import org.apache.poi.xslf.usermodel.XSLFPictureShape;
import org.apache.poi.xslf.usermodel.XSLFSlide;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import com.hsk.material.config.MaterialProperties;
import com.hsk.material.domain.MaterialFileType;
import com.hsk.material.service.SlideRenderService.RenderedPageResult;

class SlideRenderServiceTest {

	@TempDir
	Path tempDir;

	@Test
	@DisplayName("Chuyển đổi PPTX chứa ảnh SVG vector (Batik) sang PNG không bị lỗi NoClassDefFoundError")
	void renderPptxWithEmbeddedSvgSucceeds() throws Exception {
		MaterialProperties props = new MaterialProperties();
		props.setStorageDir(tempDir.resolve("storage").toString());
		props.setMaxPages(150);
		props.setSofficePath("");

		MaterialStorageService storageService = new MaterialStorageService(props);
		SlideRenderService renderService = new SlideRenderService(props, storageService);

		Path pptxFile = tempDir.resolve("svg-sample.pptx");
		String sampleSvg = """
				<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">
				  <circle cx="60" cy="60" r="50" fill="#10b981"/>
				</svg>
				""";

		try (XMLSlideShow ppt = new XMLSlideShow(); OutputStream os = Files.newOutputStream(pptxFile)) {
			XSLFSlide slide = ppt.createSlide();

			XSLFAutoShape title = slide.createAutoShape();
			title.setShapeType(ShapeType.RECT);
			title.setAnchor(new Rectangle(40, 40, 400, 80));
			title.setFillColor(new Color(240, 253, 244));
			title.setText("第二课 你是哪国人");

			XSLFPictureData svgPic = ppt.addPicture(
					sampleSvg.getBytes(StandardCharsets.UTF_8),
					PictureData.PictureType.SVG
			);
			XSLFPictureShape picShape = slide.createPicture(svgPic);
			picShape.setAnchor(new Rectangle(100, 160, 120, 120));

			ppt.write(os);
		}

		List<RenderedPageResult> pages = renderService.renderToPngPages(
				1L, "bundle-svg-test", MaterialFileType.PPTX, pptxFile
		);

		assertEquals(1, pages.size());
		Path renderedPng = storageService.resolveSafe(pages.get(0).imageStoragePath());
		assertTrue(Files.exists(renderedPng));
		assertTrue(Files.size(renderedPng) > 0);
	}
}

