use std::fs::File;
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipWriter};

/// Extensions for formats that are already compressed, where Deflate would
/// just burn CPU for no size benefit.
const ALREADY_COMPRESSED: &[&str] = &[
    "jpg", "jpeg", "png", "gif", "webp", "heic", "heif", "avif", "mp4", "mov", "m4v", "mkv", "avi",
    "webm", "mp3", "m4a", "aac", "flac", "ogg", "zip", "7z", "rar", "gz", "bz2", "xz", "zst", "pdf",
    "docx", "xlsx", "pptx",
];

/// Prefix for temporary ZIP archive files created in the system temp directory.
pub const TEMP_PREFIX: &str = "homefs-zip-";

/// Prefix for in-progress partial upload temp files inside target directories.
pub const PARTIAL_UPLOAD_PREFIX: &str = ".homefs-part-";

pub enum ZipBuildError {
    Io(io::Error),
    TooLarge(u64),
}

impl From<io::Error> for ZipBuildError {
    fn from(e: io::Error) -> Self {
        Self::Io(e)
    }
}

fn compression_for(name: &str) -> CompressionMethod {
    let ext = name.rsplit('.').next().unwrap_or("").to_ascii_lowercase();
    if ALREADY_COMPRESSED.contains(&ext.as_str()) {
        CompressionMethod::Stored
    } else {
        CompressionMethod::Deflated
    }
}

/// Recursively zips the contents of `dir` into `dest`, skipping symlinks,
/// in-progress partial uploads, and (unless `include_hidden`) dot-files.
pub fn build_zip(
    dir: &Path,
    dest: &Path,
    max_bytes: u64,
    include_hidden: bool,
) -> Result<(u64, u64), ZipBuildError> {
    let file = File::create(dest)?;
    let mut zip = ZipWriter::new(file);
    let mut total_size: u64 = 0;
    let mut file_count: u64 = 0;

    let outcome = (|| -> Result<(), ZipBuildError> {
        let mut stack: Vec<PathBuf> = vec![PathBuf::new()];
        while let Some(rel_dir) = stack.pop() {
            for entry in std::fs::read_dir(dir.join(&rel_dir))? {
                let entry = entry?;
                let file_name = entry.file_name();
                let name_str = file_name.to_string_lossy();
                if name_str.starts_with(PARTIAL_UPLOAD_PREFIX) {
                    continue;
                }
                if !include_hidden && name_str.starts_with('.') {
                    continue;
                }

                let file_type = entry.file_type()?;
                let rel_path = rel_dir.join(&file_name);
                // Always use forward slashes inside ZIP archives (ZIP spec).
                let zip_name = rel_path.to_string_lossy().replace('\\', "/");

                if file_type.is_dir() {
                    zip.add_directory(format!("{zip_name}/"), SimpleFileOptions::default())
                        .map_err(|e| io::Error::other(e.to_string()))?;
                    stack.push(rel_path);
                } else if file_type.is_file() {
                    let options =
                        SimpleFileOptions::default().compression_method(compression_for(&zip_name));
                    zip.start_file(zip_name, options)
                        .map_err(|e| io::Error::other(e.to_string()))?;

                    let mut src = File::open(entry.path())?;
                    let mut buf = [0u8; 65536];
                    loop {
                        let n = src.read(&mut buf)?;
                        if n == 0 {
                            break;
                        }
                        total_size += n as u64;
                        if total_size > max_bytes {
                            return Err(ZipBuildError::TooLarge(total_size));
                        }
                        zip.write_all(&buf[..n])?;
                    }
                    file_count += 1;
                }
            }
        }
        Ok(())
    })();

    match outcome {
        Ok(()) => {
            zip.finish().map_err(|e| io::Error::other(e.to_string()))?;
            Ok((total_size, file_count))
        }
        Err(e) => {
            drop(zip);
            let _ = std::fs::remove_file(dest);
            Err(e)
        }
    }
}
