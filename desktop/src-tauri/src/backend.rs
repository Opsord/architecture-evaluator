use serde::Serialize;
use std::fs::{self, OpenOptions};
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use tauri::path::BaseDirectory;
use tauri::{AppHandle, Emitter, Manager};

const HEALTH_TIMEOUT: Duration = Duration::from_secs(60);
const HEALTH_POLL_INTERVAL: Duration = Duration::from_millis(250);
const MAX_START_ATTEMPTS: usize = 3;

#[derive(Clone, Debug, Serialize)]
pub struct BackendStatus {
    pub url: Option<String>,
    pub token: Option<String>,
    pub ready: bool,
    pub error: Option<String>,
}

impl Default for BackendStatus {
    fn default() -> Self {
        Self {
            url: None,
            token: None,
            ready: false,
            error: None,
        }
    }
}

struct ManagedProcess {
    child: Child,
    #[cfg(windows)]
    _job_guard: Option<windows_job::JobObjectGuard>,
}

struct InnerState {
    status: BackendStatus,
    process: Option<ManagedProcess>,
    tmp_dir: Option<PathBuf>,
    starting: bool,
}

#[derive(Clone)]
pub struct BackendManager {
    inner: Arc<Mutex<InnerState>>,
}

impl BackendManager {
    pub fn new() -> Self {
        Self {
            inner: Arc::new(Mutex::new(InnerState {
                status: BackendStatus::default(),
                process: None,
                tmp_dir: None,
                starting: false,
            })),
        }
    }

    pub fn status(&self) -> BackendStatus {
        self.inner
            .lock()
            .map(|guard| guard.status.clone())
            .unwrap_or_else(|_| BackendStatus {
                url: None,
                token: None,
                ready: false,
                error: Some("Internal backend state lock error.".to_string()),
            })
    }

    pub fn start_async(&self, app: AppHandle) {
        {
            let mut guard = match self.inner.lock() {
                Ok(g) => g,
                Err(_) => return,
            };
            if guard.starting {
                return;
            }
            guard.starting = true;
            guard.status = BackendStatus::default();
        }

        let manager = self.clone();
        thread::spawn(move || {
            let result = manager.launch_with_retries(&app);
            let final_status = match result {
                Ok((url, token)) => BackendStatus {
                    url: Some(url),
                    token: Some(token),
                    ready: true,
                    error: None,
                },
                Err(err) => BackendStatus {
                    url: None,
                    token: None,
                    ready: false,
                    error: Some(err),
                },
            };

            if let Ok(mut guard) = manager.inner.lock() {
                guard.status = final_status.clone();
                guard.starting = false;
            }

            let event_name = if final_status.ready {
                "backend-ready"
            } else {
                "backend-error"
            };
            let _ = app.emit(event_name, &final_status);
        });
    }

    pub fn restart(&self, app: AppHandle) -> BackendStatus {
        self.shutdown();
        self.start_async(app);
        self.status()
    }

    pub fn shutdown(&self) {
        let (process, tmp_dir) = {
            let mut guard = match self.inner.lock() {
                Ok(g) => g,
                Err(_) => return,
            };
            guard.status = BackendStatus::default();
            guard.starting = false;
            (guard.process.take(), guard.tmp_dir.clone())
        };

        if let Some(mut managed) = process {
            terminate_child(&mut managed.child);
        }

        if let Some(dir) = tmp_dir {
            let _ = fs::remove_dir_all(&dir);
        }
    }

    fn launch_with_retries(&self, app: &AppHandle) -> Result<(String, String), String> {
        let (java_bin, jar_path) = resolve_backend_binaries(app)?;
        let node_extractor = resolve_node_extractor(app);
        let log_path = prepare_log_file(app)?;
        let tmp_dir = prepare_tmp_dir(app)?;

        if let Ok(mut guard) = self.inner.lock() {
            guard.tmp_dir = Some(tmp_dir.clone());
        }

        let token = generate_session_token()?;
        let mut last_error = String::from("Failed to start backend.");

        for attempt in 1..=MAX_START_ATTEMPTS {
            let port = find_free_port().map_err(|e| format!("Could not allocate a free local port: {e}"))?;
            let managed = spawn_jvm(
                &java_bin,
                &jar_path,
                node_extractor.as_deref(),
                &tmp_dir,
                &log_path,
                port,
                &token,
            )?;

            {
                let mut guard = self
                    .inner
                    .lock()
                    .map_err(|_| "Internal lock error while storing backend process.".to_string())?;
                guard.process = Some(managed);
            }

            match self.wait_until_healthy(port, &log_path) {
                Ok(()) => {
                    let url = format!("http://127.0.0.1:{port}/api/orchestrator");
                    return Ok((url, token));
                }
                Err(err) => {
                    last_error = err;
                    self.kill_current_process();
                    if attempt < MAX_START_ATTEMPTS {
                        thread::sleep(Duration::from_millis(300));
                    }
                }
            }
        }

        Err(last_error)
    }

    fn kill_current_process(&self) {
        let process = {
            let mut guard = match self.inner.lock() {
                Ok(g) => g,
                Err(_) => return,
            };
            guard.process.take()
        };
        if let Some(mut managed) = process {
            terminate_child(&mut managed.child);
        }
    }

    fn wait_until_healthy(&self, port: u16, log_path: &Path) -> Result<(), String> {
        let deadline = Instant::now() + HEALTH_TIMEOUT;
        while Instant::now() < deadline {
            if is_health_up(port) {
                return Ok(());
            }

            if let Ok(mut guard) = self.inner.lock() {
                if let Some(managed) = guard.process.as_mut() {
                    if let Ok(Some(exit_status)) = managed.child.try_wait() {
                        let tail = read_log_tail(log_path, 600);
                        return Err(format!(
                            "The Java analysis engine exited unexpectedly ({exit_status}). Log tail:\n{tail}"
                        ));
                    }
                }
            }

            thread::sleep(HEALTH_POLL_INTERVAL);
        }

        let tail = read_log_tail(log_path, 600);
        Err(format!(
            "Timed out waiting for the Java analysis engine to become ready on port {port}. Log tail:\n{tail}"
        ))
    }
}

fn resolve_backend_binaries(app: &AppHandle) -> Result<(PathBuf, PathBuf), String> {
    let java_rel = if cfg!(windows) {
        "jre/bin/java.exe"
    } else {
        "jre/bin/java"
    };

    let jar_path = resolve_backend_jar(app)?;

    if let Ok(java_res) = app.path().resolve(java_rel, BaseDirectory::Resource) {
        if java_res.is_file() {
            return Ok((java_res, jar_path));
        }
    }

    #[cfg(debug_assertions)]
    {
        let dev_java = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("resources")
            .join(java_rel);
        if dev_java.is_file() {
            return Ok((dev_java, jar_path));
        }
    }

    #[cfg(target_os = "linux")]
    {
        if let Some(archive_path) = resolve_linux_jre_archive(app) {
            let java_bin = ensure_linux_jre_extracted(app, &archive_path)?;
            return Ok((java_bin, jar_path));
        }
    }

    Err(format!(
        "Bundled Java runtime or backend JAR not found. Run the prepare-backend script before building."
    ))
}

fn resolve_backend_jar(app: &AppHandle) -> Result<PathBuf, String> {
    if let Ok(jar_res) = app.path().resolve("backend/app.jar", BaseDirectory::Resource) {
        if jar_res.is_file() {
            return Ok(jar_res);
        }
    }

    #[cfg(debug_assertions)]
    {
        let dev_jar = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("resources")
            .join("backend/app.jar");
        if dev_jar.is_file() {
            return Ok(dev_jar);
        }
    }

    Err(String::from(
        "Bundled backend JAR not found. Run the prepare-backend script before building.",
    ))
}

fn resolve_node_extractor(app: &AppHandle) -> Option<PathBuf> {
    let rel = if cfg!(windows) {
        "analyzers/ts-extractor.exe"
    } else {
        "analyzers/ts-extractor"
    };

    if let Ok(res_path) = app.path().resolve(rel, BaseDirectory::Resource) {
        if res_path.is_file() {
            return Some(res_path);
        }
    }

    #[cfg(debug_assertions)]
    {
        let dev_path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("resources")
            .join(rel);
        if dev_path.is_file() {
            return Some(dev_path);
        }
    }

    None
}

#[cfg(target_os = "linux")]
fn resolve_linux_jre_archive(app: &AppHandle) -> Option<PathBuf> {
    if let Ok(archive_res) = app.path().resolve("jre.tar.gz", BaseDirectory::Resource) {
        if archive_res.is_file() {
            return Some(archive_res);
        }
    }

    #[cfg(debug_assertions)]
    {
        let dev_archive = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("resources")
            .join("jre.tar.gz");
        if dev_archive.is_file() {
            return Some(dev_archive);
        }
    }

    None
}

#[cfg(target_os = "linux")]
fn ensure_linux_jre_extracted(app: &AppHandle, archive_path: &Path) -> Result<PathBuf, String> {
    use flate2::read::GzDecoder;
    use std::os::unix::fs::PermissionsExt;
    use tar::Archive;

    let data_dir = app
        .path()
        .app_local_data_dir()
        .map_err(|e| format!("Unable to resolve app local data directory: {e}"))?;
    let runtime_dir = data_dir.join("runtime");
    let version = app.package_info().version.to_string();
    let target_name = format!("jre-{version}");
    let target_dir = runtime_dir.join(&target_name);
    let java_bin = target_dir.join("bin/java");

    if java_bin.is_file() {
        return Ok(java_bin);
    }

    fs::create_dir_all(&runtime_dir)
        .map_err(|e| format!("Unable to create runtime directory: {e}"))?;

    let tmp_dir = runtime_dir.join(format!("{target_name}.tmp-{}", std::process::id()));
    if tmp_dir.exists() {
        let _ = fs::remove_dir_all(&tmp_dir);
    }
    fs::create_dir_all(&tmp_dir)
        .map_err(|e| format!("Unable to create temporary JRE directory: {e}"))?;

    let extract_result = (|| -> Result<(), String> {
        let file = fs::File::open(archive_path)
            .map_err(|e| format!("Unable to open bundled JRE archive: {e}"))?;
        let decoder = GzDecoder::new(file);
        let mut archive = Archive::new(decoder);
        archive
            .unpack(&tmp_dir)
            .map_err(|e| format!("Unable to extract bundled JRE archive: {e}"))?;

        for rel in ["bin/java", "lib/jspawnhelper"] {
            let path = tmp_dir.join(rel);
            if path.is_file() {
                let mut perms = fs::metadata(&path)
                    .map_err(|e| format!("Unable to read permissions for {rel}: {e}"))?
                    .permissions();
                perms.set_mode(perms.mode() | 0o111);
                fs::set_permissions(&path, perms)
                    .map_err(|e| format!("Unable to set executable bit on {rel}: {e}"))?;
            }
        }
        Ok(())
    })();

    if let Err(err) = extract_result {
        let _ = fs::remove_dir_all(&tmp_dir);
        return Err(err);
    }

    if target_dir.exists() {
        let _ = fs::remove_dir_all(&target_dir);
    }
    if let Err(e) = fs::rename(&tmp_dir, &target_dir) {
        let _ = fs::remove_dir_all(&tmp_dir);
        if !java_bin.is_file() {
            return Err(format!("Unable to finalize extracted JRE directory: {e}"));
        }
    }

    if let Ok(entries) = fs::read_dir(&runtime_dir) {
        for entry in entries.flatten() {
            let name = entry.file_name();
            let name_str = name.to_string_lossy();
            if name_str.starts_with("jre-") && name_str != target_name {
                let _ = fs::remove_dir_all(entry.path());
            }
        }
    }

    if !java_bin.is_file() {
        return Err(String::from(
            "Extracted JRE is missing bin/java executable.",
        ));
    }

    Ok(java_bin)
}

fn prepare_log_file(app: &AppHandle) -> Result<PathBuf, String> {
    let log_dir = app
        .path()
        .app_log_dir()
        .map_err(|e| format!("Unable to resolve app log directory: {e}"))?;
    fs::create_dir_all(&log_dir).map_err(|e| format!("Unable to create log directory: {e}"))?;
    Ok(log_dir.join("backend.log"))
}

fn prepare_tmp_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let cache_dir = app
        .path()
        .app_cache_dir()
        .map_err(|e| format!("Unable to resolve app cache directory: {e}"))?;
    let tmp_dir = cache_dir.join("tmp");
    if tmp_dir.exists() {
        let _ = fs::remove_dir_all(&tmp_dir);
    }
    fs::create_dir_all(&tmp_dir).map_err(|e| format!("Unable to create temp directory: {e}"))?;
    Ok(tmp_dir)
}

fn spawn_jvm(
    java_bin: &Path,
    jar_path: &Path,
    node_extractor: Option<&Path>,
    tmp_dir: &Path,
    log_path: &Path,
    port: u16,
    token: &str,
) -> Result<ManagedProcess, String> {
    let stdout_file = OpenOptions::new()
        .create(true)
        .write(true)
        .truncate(true)
        .open(log_path)
        .map_err(|e| format!("Unable to open backend log file: {e}"))?;
    let stderr_file = stdout_file
        .try_clone()
        .map_err(|e| format!("Unable to clone backend log file handle: {e}"))?;

    let java_bin = normalize_path_for_jvm(java_bin);
    let jar_path = normalize_path_for_jvm(jar_path);
    let tmp_dir = normalize_path_for_jvm(tmp_dir);

    let mut cmd = Command::new(&java_bin);
    cmd.arg("-Xms128m")
        .arg("-Xmx1024m")
        .arg(format!("-Djava.io.tmpdir={}", tmp_dir.display()))
        .arg("-Dspring.profiles.active=desktop")
        .arg("-Dserver.address=127.0.0.1")
        .arg(format!("-Dserver.port={port}"));

    if let Some(extractor) = node_extractor {
        let normalized_extractor = normalize_path_for_jvm(extractor);
        cmd.arg(format!(
            "-Darchev.node-extractor.executable={}",
            normalized_extractor.display()
        ));
    }

    cmd.arg("-jar")
        .arg(&jar_path)
        .env("ARCHEV_DESKTOP_TOKEN", token)
        .stdin(Stdio::null())
        .stdout(Stdio::from(stdout_file))
        .stderr(Stdio::from(stderr_file));

    #[cfg(debug_assertions)]
    {
        cmd.env(
            "ARCHEV_CORS_ALLOWED_ORIGINS",
            "http://tauri.localhost,https://tauri.localhost,tauri://localhost,http://localhost:5173,http://127.0.0.1:5173",
        );
    }

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    #[cfg(target_os = "linux")]
    {
        use std::os::unix::process::CommandExt;
        let parent_pid = unsafe { libc::getpid() };
        unsafe {
            cmd.pre_exec(move || {
                libc::prctl(libc::PR_SET_PDEATHSIG, libc::SIGTERM);
                if libc::getppid() != parent_pid {
                    libc::_exit(1);
                }
                Ok(())
            });
        }
    }

    let child = cmd
        .spawn()
        .map_err(|e| format!("Failed to spawn JVM ({}): {e}", java_bin.display()))?;

    #[cfg(windows)]
    let job_guard = windows_job::assign_to_kill_on_close_job(&child).ok();

    Ok(ManagedProcess {
        child,
        #[cfg(windows)]
        _job_guard: job_guard,
    })
}

fn terminate_child(child: &mut Child) {
    #[cfg(target_os = "linux")]
    {
        let pid = child.id() as libc::pid_t;
        unsafe {
            libc::kill(pid, libc::SIGTERM);
        }
        let deadline = Instant::now() + Duration::from_secs(2);
        while Instant::now() < deadline {
            if let Ok(Some(_)) = child.try_wait() {
                return;
            }
            thread::sleep(Duration::from_millis(50));
        }
    }

    let _ = child.kill();
    let _ = child.wait();
}

pub fn generate_session_token() -> Result<String, String> {
    let mut bytes = [0u8; 32];
    getrandom::getrandom(&mut bytes).map_err(|e| format!("Failed to generate session token: {e}"))?;
    let mut hex = String::with_capacity(64);
    for b in bytes {
        use std::fmt::Write;
        let _ = write!(&mut hex, "{b:02x}");
    }
    Ok(hex)
}

pub fn find_free_port() -> std::io::Result<u16> {
    let listener = TcpListener::bind("127.0.0.1:0")?;
    let port = listener.local_addr()?.port();
    drop(listener);
    Ok(port)
}

fn is_health_up(port: u16) -> bool {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let Ok(mut stream) = TcpStream::connect_timeout(&addr, Duration::from_millis(400)) else {
        return false;
    };
    let _ = stream.set_read_timeout(Some(Duration::from_millis(500)));
    let _ = stream.set_write_timeout(Some(Duration::from_millis(500)));

    let request = format!(
        "GET /actuator/health HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n\r\n"
    );
    if stream.write_all(request.as_bytes()).is_err() {
        return false;
    }

    let mut response = String::new();
    let _ = stream.read_to_string(&mut response);
    parse_health_response(&response)
}

pub fn parse_health_response(response: &str) -> bool {
    let status_ok = response.starts_with("HTTP/1.1 200") || response.starts_with("HTTP/1.0 200");
    status_ok && response.contains("\"status\":\"UP\"")
}

fn normalize_path_for_jvm(path: &Path) -> PathBuf {
    #[cfg(windows)]
    {
        let raw = path.to_string_lossy();
        if let Some(stripped) = raw.strip_prefix(r"\\?\") {
            return PathBuf::from(stripped);
        }
    }
    path.to_path_buf()
}

fn read_log_tail(log_path: &Path, max_chars: usize) -> String {
    let Ok(content) = fs::read_to_string(log_path) else {
        return String::from("(log unavailable)");
    };
    let len = content.len();
    if len <= max_chars {
        content
    } else {
        let start = content.floor_char_boundary(len - max_chars);
        content[start..].to_string()
    }
}

#[cfg(windows)]
mod windows_job {
    use std::mem::size_of;
    use std::os::windows::io::AsRawHandle;
    use std::process::Child;
    use std::ptr::null_mut;
    use windows_sys::Win32::Foundation::{CloseHandle, HANDLE};
    use windows_sys::Win32::System::JobObjects::{
        AssignProcessToJobObject, CreateJobObjectW, JobObjectExtendedLimitInformation,
        SetInformationJobObject, JOBOBJECT_EXTENDED_LIMIT_INFORMATION,
        JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    };

    pub struct JobObjectGuard(HANDLE);

    unsafe impl Send for JobObjectGuard {}
    unsafe impl Sync for JobObjectGuard {}

    impl Drop for JobObjectGuard {
        fn drop(&mut self) {
            unsafe {
                CloseHandle(self.0);
            }
        }
    }

    pub fn assign_to_kill_on_close_job(child: &Child) -> Result<JobObjectGuard, ()> {
        unsafe {
            let job = CreateJobObjectW(null_mut(), null_mut());
            if job.is_null() {
                return Err(());
            }

            let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
            info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;

            let set_ok = SetInformationJobObject(
                job,
                JobObjectExtendedLimitInformation,
                &mut info as *mut _ as *mut _,
                size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
            );
            if set_ok == 0 {
                CloseHandle(job);
                return Err(());
            }

            let assign_ok = AssignProcessToJobObject(job, child.as_raw_handle() as HANDLE);
            if assign_ok == 0 {
                CloseHandle(job);
                return Err(());
            }

            Ok(JobObjectGuard(job))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generates_64_char_hex_session_token() {
        let t1 = generate_session_token().expect("token 1");
        let t2 = generate_session_token().expect("token 2");
        assert_eq!(t1.len(), 64);
        assert!(t1.chars().all(|c| c.is_ascii_hexdigit()));
        assert_ne!(t1, t2);
    }

    #[test]
    fn allocates_non_zero_free_port() {
        let port = find_free_port().expect("free port");
        assert!(port > 0);
    }

    #[test]
    fn parses_actuator_health_response() {
        assert!(parse_health_response(
            "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\n\r\n{\"status\":\"UP\"}"
        ));
        assert!(!parse_health_response(
            "HTTP/1.1 503 Service Unavailable\r\n\r\n{\"status\":\"DOWN\"}"
        ));
        assert!(!parse_health_response(""));
    }

    #[cfg(windows)]
    #[test]
    fn strips_windows_verbatim_prefix_for_jvm() {
        let verbatim = Path::new(r"\\?\C:\Program Files\Architecture Evaluator\backend\app.jar");
        assert_eq!(
            normalize_path_for_jvm(verbatim),
            PathBuf::from(r"C:\Program Files\Architecture Evaluator\backend\app.jar")
        );
    }
}
