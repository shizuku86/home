//! Registers the service and removes it (run as an administrator). The
//! user and the app are written into the service's command line, which
//! only an administrator can change.

use std::ffi::{OsStr, OsString};
use std::path::PathBuf;
use std::time::Duration;

use windows_service::service::{
    ServiceAccess, ServiceAction, ServiceActionType, ServiceErrorControl, ServiceFailureActions,
    ServiceFailureResetPeriod, ServiceInfo, ServiceStartType, ServiceState, ServiceType,
};
use windows_service::service_manager::{ServiceManager, ServiceManagerAccess};

use crate::service_names::{DESCRIPTION, DISPLAY, NAME};
use crate::token_user;

/// The app beside this program, by default.
const APP: &str = "home-windows.exe";

pub fn install(app: Option<PathBuf>) -> Result<(), String> {
    let me = std::env::current_exe().map_err(|error| error.to_string())?;
    let app = match app {
        Some(app) => app,
        None => me.with_file_name(APP),
    };
    let app = app
        .canonicalize()
        .map_err(|_| format!("アプリが見つかりません: {}", app.display()))?;
    let user = token_user::current().ok_or("インストールする人が分かりませんでした。")?;
    let manager = manager(ServiceManagerAccess::CONNECT | ServiceManagerAccess::CREATE_SERVICE)?;
    let info = ServiceInfo {
        name: NAME.into(),
        display_name: DISPLAY.into(),
        service_type: ServiceType::OWN_PROCESS,
        start_type: ServiceStartType::AutoStart,
        error_control: ServiceErrorControl::Normal,
        executable_path: me,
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
    println!("サービスを削除しました。");
    Ok(())
}

fn manager(access: ServiceManagerAccess) -> Result<ServiceManager, String> {
    ServiceManager::local_computer(None::<&str>, access).map_err(|error| {
        format!("サービスを扱えませんでした。管理者として実行してください（{error}）。")
    })
}

fn failed(what: &str, error: windows_service::Error) -> String {
    format!("サービスの{what}に失敗しました（{error}）。")
}
