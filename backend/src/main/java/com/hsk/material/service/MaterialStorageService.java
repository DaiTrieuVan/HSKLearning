package com.hsk.material.service;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.Comparator;
import java.util.Iterator;
import java.util.Locale;
import java.util.stream.Stream;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageOutputStream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;

import com.hsk.common.api.ApiErrorCode;
import com.hsk.common.api.ApiException;
import com.hsk.material.config.MaterialProperties;

import jakarta.annotation.PostConstruct;

/**
 * Lưu trữ và truy xuất tệp giáo trình gốc & slide ảnh PNG trong thư mục riêng tư ngoài web root.
 */
@Service
public class MaterialStorageService {

	private static final Logger log = LoggerFactory.getLogger(MaterialStorageService.class);

	private final MaterialProperties properties;

	public MaterialStorageService(MaterialProperties properties) {
		this.properties = properties;
	}

	@PostConstruct
	public void initStorage() {
		try {
			Path root = rootDir();
			if (!Files.exists(root)) {
				Files.createDirectories(root);
			}
			log.info("Khởi tạo thành công thư mục lưu trữ giáo trình riêng tư tại: {}", root);
		} catch (Exception ex) {
			log.warn("Không thể tự động tạo thư mục giáo trình tại {}: {}", properties.getStorageDir(), ex.getMessage());
		}
	}

	public Path rootDir() {
		return Paths.get(properties.getStorageDir()).toAbsolutePath().normalize();
	}

	/**
	 * Kiểm tra chống path traversal trước khi đọc bất kỳ tệp nào từ đĩa.
	 */
	public Path resolveSafe(String relativePath) {
		if (relativePath == null || relativePath.isBlank()) {
			throw new ApiException(ApiErrorCode.MATERIAL_NOT_FOUND);
		}
		Path root = rootDir();
		Path resolved = root.resolve(relativePath).normalize();
		if (!resolved.startsWith(root)) {
			throw new ApiException(ApiErrorCode.FORBIDDEN);
		}
		return resolved;
	}

	public String saveOriginalFile(Long teacherId, String uuid, String extension, InputStream inputStream) {
		String safeExt = extension.startsWith(".") ? extension.toLowerCase() : "." + extension.toLowerCase();
		String relativePath = teacherId + "/" + uuid + "/original" + safeExt;
		Path target = resolveSafe(relativePath);
		try {
			if (target.getParent() != null && !Files.exists(target.getParent())) {
				Files.createDirectories(target.getParent());
			}
			Files.copy(inputStream, target, StandardCopyOption.REPLACE_EXISTING);
			return relativePath;
		} catch (IOException ex) {
			log.error("Failed to store original material file at {}: {}", target, ex.getMessage(), ex);
			throw new ApiException(ApiErrorCode.INTERNAL_ERROR, "Không thể lưu tệp giáo trình lên máy chủ. Vui lòng kiểm tra quyền ghi thư mục lưu trữ");
		}
	}

	public String saveSlidePng(Long teacherId, String uuid, int pageNumber, BufferedImage image) {
		String filename = String.format("page_%03d.png", pageNumber);
		String relativePath = teacherId + "/" + uuid + "/slides/" + filename;
		Path target = resolveSafe(relativePath);
		try {
			if (target.getParent() != null && !Files.exists(target.getParent())) {
				Files.createDirectories(target.getParent());
			}
			ImageIO.write(image, "png", target.toFile());
			return relativePath;
		} catch (IOException ex) {
			log.error("Failed to store rendered slide PNG at {}: {}", target, ex.getMessage(), ex);
			throw new ApiException(ApiErrorCode.INTERNAL_ERROR, "Không thể lưu trang slide đã render");
		}
	}

	/**
	 * Lưu slide đã rasterize dưới dạng JPEG chất lượng cao (mặc định 0.88) giúp giảm 6–10x dung lượng so với PNG
	 * trong khi vẫn giữ độ nét chữ Hán/Pinyin trên màn hình trình chiếu.
	 */
	public String saveSlideJpeg(Long teacherId, String uuid, int pageNumber, BufferedImage image, float quality) {
		String filename = String.format("page_%03d.jpg", pageNumber);
		String relativePath = teacherId + "/" + uuid + "/slides/" + filename;
		Path target = resolveSafe(relativePath);
		BufferedImage rgbImage = image;
		boolean createdCopy = false;
		if (image.getType() != BufferedImage.TYPE_INT_RGB) {
			rgbImage = new BufferedImage(image.getWidth(), image.getHeight(), BufferedImage.TYPE_INT_RGB);
			Graphics2D g = rgbImage.createGraphics();
			try {
				g.setColor(Color.WHITE);
				g.fillRect(0, 0, image.getWidth(), image.getHeight());
				g.drawImage(image, 0, 0, null);
			} finally {
				g.dispose();
			}
			createdCopy = true;
		}
		try {
			if (target.getParent() != null && !Files.exists(target.getParent())) {
				Files.createDirectories(target.getParent());
			}
			Iterator<ImageWriter> writers = ImageIO.getImageWritersByFormatName("jpeg");
			if (!writers.hasNext()) {
				ImageIO.write(rgbImage, "jpg", target.toFile());
				return relativePath;
			}
			ImageWriter writer = writers.next();
			try (ImageOutputStream ios = ImageIO.createImageOutputStream(target.toFile())) {
				writer.setOutput(ios);
				ImageWriteParam param = writer.getDefaultWriteParam();
				if (param.canWriteCompressed()) {
					param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
					param.setCompressionQuality(Math.max(0.5f, Math.min(0.95f, quality)));
				}
				writer.write(null, new IIOImage(rgbImage, null, null), param);
			} finally {
				writer.dispose();
			}
			return relativePath;
		} catch (IOException ex) {
			log.error("Failed to store rendered slide JPEG at {}: {}", target, ex.getMessage(), ex);
			throw new ApiException(ApiErrorCode.INTERNAL_ERROR, "Không thể lưu trang slide đã render");
		} finally {
			if (createdCopy) {
				rgbImage.flush();
			}
		}
	}

	public Resource loadAsResource(String relativePath) {
		Path path = resolveSafe(relativePath);
		if (!Files.exists(path) || !Files.isRegularFile(path)) {
			throw new ApiException(ApiErrorCode.MATERIAL_NOT_FOUND);
		}
		return new FileSystemResource(path);
	}

	public MediaType resolveSlideMediaType(String relativePath) {
		if (relativePath != null) {
			String lower = relativePath.toLowerCase(Locale.ROOT);
			if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) {
				return MediaType.IMAGE_JPEG;
			}
		}
		return MediaType.IMAGE_PNG;
	}

	public byte[] readAllBytes(String relativePath) {
		Path path = resolveSafe(relativePath);
		if (!Files.exists(path) || !Files.isRegularFile(path)) {
			throw new ApiException(ApiErrorCode.MATERIAL_NOT_FOUND);
		}
		try {
			return Files.readAllBytes(path);
		} catch (IOException ex) {
			log.error("Failed to read stored material file {}", path, ex);
			throw new ApiException(ApiErrorCode.INTERNAL_ERROR);
		}
	}

	public void deleteSlidesDirectory(Long teacherId, String uuid) {
		Path slidesDir = resolveSafe(teacherId + "/" + uuid + "/slides");
		deleteRecursively(slidesDir);
	}

	public void deleteMaterialBundle(String originalStoragePath) {
		if (originalStoragePath == null || originalStoragePath.isBlank()) {
			return;
		}
		try {
			Path original = resolveSafe(originalStoragePath);
			Path bundleDir = original.getParent();
			deleteRecursively(bundleDir);
		} catch (RuntimeException ex) {
			log.warn("Failed to clean up material storage bundle for {}", originalStoragePath, ex);
		}
	}

	private void deleteRecursively(Path dir) {
		if (dir == null || !Files.exists(dir)) {
			return;
		}
		try (Stream<Path> walk = Files.walk(dir)) {
			walk.sorted(Comparator.reverseOrder()).forEach(path -> {
				try {
					Files.deleteIfExists(path);
				} catch (IOException ex) {
					log.warn("Could not delete path {}", path, ex);
				}
			});
		} catch (IOException ex) {
			log.warn("Failed walking directory {}", dir, ex);
		}
	}
}
