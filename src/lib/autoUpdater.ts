import electronUpdater, { CancellationToken } from "electron-updater";
import log from "electron-log";
import { app } from "electron";

const { autoUpdater } = electronUpdater;

interface DownloadProgress {
  transferred: number;
  total: number;
  percent: number;
}

interface AutoUpdaterProps {
  enabled: boolean;
  autoDownload: boolean;
  autoCheck: boolean;
  devMode: boolean;
  autoInstall: boolean;
}



export default class AppUpdater {
  private enabled = true;
  private configured = false;
  private updateReady = false;
  private isPackaged = app.isPackaged;
  private downloading = false;
  private autoDownload = false;
  private autoInstall = false;
  private updateAvailable = false;
  private cancellationToken: CancellationToken | null = null;
  private progress: DownloadProgress = {
    transferred: 0,
    total: 0,
    percent: 0,
  };

  constructor(options?: Partial<AutoUpdaterProps>) {
    if (options?.devMode && !this.isPackaged) {
      autoUpdater.forceDevUpdateConfig = true;
      autoUpdater.autoDownload = false;
      this.isPackaged = true;
    }
    if (!this.isPackaged) return;
    this.configure(options);
  }

  configure(options?: Partial<AutoUpdaterProps>) {
    this.enabled = options?.enabled ?? true;

    log.transports.file.level = "debug";
    autoUpdater.logger = log;

    autoUpdater.autoDownload = false;
    this.autoDownload = options?.autoDownload ?? false;
    this.autoInstall = options?.autoInstall ?? false;
    if (!autoUpdater.autoDownload) {
      console.log("Auto download is off");
    } else {
      console.log("Auto download is on");
    }
    autoUpdater.autoInstallOnAppQuit = false;

    if (!this.configured) {
      this.registerEvents();
      this.configured = true;
    }

    if (this.enabled && (options?.autoCheck ?? true)) {
      this.check();
    }
  }

  private registerEvents() {
    autoUpdater.on("checking-for-update", () => {
      log.info("Checking for updates...");
    });

    autoUpdater.on("update-available", (info) => {
      log.info("Update available:", info.version);
      this.updateAvailable = true;
    });

    autoUpdater.on("update-not-available", () => {
      log.info("No updates available");
      this.updateAvailable = false;

    });

    autoUpdater.on("download-progress", (progress) => {
      this.progress = {
        transferred: progress.transferred,
        total: progress.total,
        percent: progress.percent,
      };
    });

    autoUpdater.on("update-downloaded", (info) => {
      this.updateReady = true;
      if (this.autoInstall) {
        this.install();
      }
      log.info("Update downloaded:", info.version);
    });

    autoUpdater.on("error", (err) => {
      log.error("Updater error:", err);
    });
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  isEnabled() {
    return this.enabled;
  }

  async check() {
    if (!this.isPackaged || !this.enabled) return null;

    let res = await autoUpdater.checkForUpdates();
    if (res?.isUpdateAvailable && this.autoDownload) {
      this.download();
    }
    return res;
  }

  async download() {
    if (this.downloading) return;

    if (!this.isPackaged || !this.enabled) return null;

    this.updateReady = false;
    this.progress = {
      transferred: 0,
      total: 0,
      percent: 0,
    };

    this.cancellationToken = new CancellationToken();
    this.downloading = true;

    try {
      return await autoUpdater.downloadUpdate(this.cancellationToken);
    } finally {
      this.downloading = false;
      this.cancellationToken = null;
    }
  }
  cancelDownload() {
    if (!this.downloading || !this.cancellationToken) return;

    this.cancellationToken.cancel();
    this.downloading = false;
    console.log("download cancelled");
  }

  isUpdateReady() {
    return this.updateReady;
  }
  isUpdateAvailable() {
    return this.updateAvailable;
  }
  getDownloadProgress(): DownloadProgress {
    return { ...this.progress };
  }
  getUpdaterSettings() : AutoUpdaterProps {
    return {
      enabled : this.enabled,
      autoCheck : true,
      autoDownload : this.autoDownload,
      autoInstall : this.autoInstall,
      devMode : false
    }
  }
  install() {
    if (!this.isPackaged || !this.updateReady) return;

    autoUpdater.quitAndInstall();
  }
}
