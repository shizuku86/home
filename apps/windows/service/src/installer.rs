//! Registers the service and removes it (run as an administrator). The
//! service's program is copied first under Program Files, which only an
//! administrator can write: a program anyone could replace must not run
//! as SYSTEM. The user and the app are written into the service's command
//! line, which only an administrator can change. (The app itself runs as
//! the user, so it may stay where it is.)

use std::ffi::{OsStr, OsString};
use std::fs;
use std::os::windows::ffi::OsStrExt;
use std::path::PathBuf;
use std::thread;
use std::time::Duration;

use windows_service::service::{
    ServiceAccess, ServiceAction, ServiceActionType, ServiceErrorControl, ServiceFailureActions,
    ServiceFailureResetPeriod, ServiceInfo, ServiceStartType, ServiceState, ServiceType,
};
use windows_service::service_manager::{ServiceManager, ServiceManagerAccess};

use windows::Win32::Storage::FileSystem::{MOVEFILE_DELAY_UNTIL_REBOOT, MoveFileExW};
use windows::core::PCWSTR;

use crate::service_names::{DESCRIPTION, DISPLAY, NAME};
use home_night::token_user;

use crate::known_folders;

/// The app beside this program, by default.
const APP: &str = "home-windows.exe";

/// The service manager's answer when there is no such service.
const ERROR_SERVICE_DOES_NOT_EXIST: i32 = 1060;

/// Where the service's program is kept: `<Program Files>\home\home-service.exe`.
fn installed_program() -> Result<PathBuf, String> {
    let folder = known_folders::program_files().ok_or("Program Files が見つかりません。")?;
    Ok(folder.join("home").join("home-service.exe"))
}

pub fn install(app: Option<PathBuf>) -> Result<(), String> {
    let me = std::env::current_exe().map_err(|error| error.to_string())?;
    let program = installed_program()?;
    let app = match app {
        Some(app) => app,
        None => me.with_file_name(APP),
    };
    let app = app
        .canonicalize()
        .map_err(|_| format!("アプリが見つかりません: {}", app.display()))?;
    let user = token_user::current().ok_or("インストールする人が分かりませんでした。")?;
    let manager = manager(ServiceManagerAccess::CONNECT | ServiceManagerAccess::CREATE_SERVICE)?;
    // Only when there is surely none: anything else (no access, being
    // deleted) leaves the program as it is.
    match manager.open_service(NAME, ServiceAccess::QUERY_STATUS) {
        Ok(_) => {
            return Err("サービスはもう登録されています。先に uninstall してください。".into());
        }
        Err(windows_service::Error::Winapi(error))
            if error.raw_os_error() == Some(ERROR_SERVICE_DOES_NOT_EXIST) => {}
        Err(error) => return Err(failed("確認", error)),
    }
    if let Some(folder) = program.parent() {
        fs::create_dir_all(folder).map_err(|error| copy_failed(&error))?;
    }
    fs::copy(&me, &program).map_err(|error| copy_failed(&error))?;
    let info = ServiceInfo {
        name: NAME.into(),
        display_name: DISPLAY.into(),
        service_type: ServiceType::OWN_PROCESS,
        start_type: ServiceStartType::AutoStart,
        error_control: ServiceErrorControl::Normal,
        executable_path: program,
        launch_arguments: vec![
            "run".into(),
            "--user".into(),
            user.into(),
            "--app".into(),
            OsString::from(app.as_os_str()),
        ],
        dependencies: vec![],
        account_name: None,
        account_password: None,
    };
    let service = manager
        .create_service(
            &info,
            ServiceAccess::CHANGE_CONFIG | ServiceAccess::START | ServiceAccess::QUERY_STATUS,
        )
        .map_err(|error| failed("登録", error))?;
    let _ = service.set_description(DESCRIPTION);
    // Ended by anything but a stop: started again after 5 seconds.
    let restart = ServiceAction {
        action_type: ServiceActionType::Restart,
        delay: Duration::from_secs(5),
    };
    service
        .update_failure_actions(ServiceFailureActions {
            reset_period: ServiceFailureResetPeriod::After(Duration::from_secs(24 * 60 * 60)),
            reboot_msg: None,
            command: None,
            actions: Some(vec![restart.clone(), restart.clone(), restart]),
        })
        .map_err(|error| failed("設定", error))?;
    // Ending with an error, not only crashing, starts it again too.
    service
        .set_failure_actions_on_non_crash_failures(true)
        .map_err(|error| failed("設定", error))?;
    service
        .start::<&OsStr>(&[])
        .map_err(|error| failed("起動", error))?;
    println!("サービスを登録して起動しました。アプリ: {}", app.display());
    Ok(())
}

pub fn uninstall() -> Result<(), String> {
    let manager = manager(ServiceManagerAccess::CONNECT)?;
    let service = manager
        .open_service(
            NAME,
            ServiceAccess::QUERY_STATUS | ServiceAccess::STOP | ServiceAccess::DELETE,
        )
        .map_err(|error| failed("確認", error))?;
    if service
        .query_status()
        .is_ok_and(|status| status.current_state != ServiceState::Stopped)
    {
        let _ = service.stop();
    }
    service.delete().map_err(|error| failed("削除", error))?;
    drop(service);
    // The program, once the service has let go of it.
    let program = installed_program()?;
    let removed = (0..20).any(|_| {
        let gone = fs::remove_file(&program).is_ok() || !program.exists();
        if !gone {
            thread::sleep(Duration::from_millis(500));
        }
        gone
    });
    if !removed {
        // Removed when Windows starts next.
        let wide: Vec<u16> = program.as_os_str().encode_wide().chain([0]).collect();
        // SAFETY: `wide` lives across the call.
        let later = unsafe {
            MoveFileExW(
                PCWSTR(wide.as_ptr()),
                PCWSTR::null(),
                MOVEFILE_DELAY_UNTIL_REBOOT,
            )
        };
        return Err(match later {
            Ok(()) => format!(
                "サービスは削除しましたが、{} は使用中のため消せませんでした。次に Windows を起動したときに消えます。",
                program.display()
            ),
            Err(error) => format!(
                "サービスは削除しましたが、{} は使用中のため消せず、次の起動時に消す予約もできませんでした（{error}）。手で消してください。",
                program.display()
            ),
        });
    }
    if let Some(folder) = program.parent() {
        let _ = fs::remove_dir(folder);
    }
    println!("サービスを削除しました。");
    Ok(())
}

fn copy_failed(error: &std::io::Error) -> String {
    format!(
        "サービスのプログラムを Program Files に置けませんでした。管理者として実行してください（{error}）。"
    )
}

fn manager(access: ServiceManagerAccess) -> Result<ServiceManager, String> {
    ServiceManager::local_computer(None::<&str>, access).map_err(|error| {
        format!("サービスを扱えませんでした。管理者として実行してください（{error}）。")
    })
}

fn failed(what: &str, error: windows_service::Error) -> String {
    format!("サービスの{what}に失敗しました（{error}）。")
}
