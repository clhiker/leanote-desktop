// var app = require('electron').app;  // Module to control application life.

const {app, BrowserWindow, Tray, Menu, ipcMain: ipc} = require('electron');
const fs = require('fs');
const path = require('path');

const isDebugMode = process.argv.includes('--devtools');

const pdfMain = require('./src/pdf_main');
const clipboardMain = require('./src/clipboard_main');
const leanoteProtocol = require('./src/leanote_protocol');
let appIcon;

const remoteMain = require('@electron/remote/main')
remoteMain.initialize();

// 必须在 app ready 前注册
leanoteProtocol.registerSchemes();

app.on('browser-window-created', (_, win) => {
    remoteMain.enable(win.webContents);
});

// Keep a global reference of the window object, if you don't, the window will
// be closed automatically when the javascript object is GCed.
let mainWindow = null;

const APP_USER_MODEL_ID = 'com.leanote.desktop';
const WINDOW_ICON = process.platform === 'darwin' ? undefined : __dirname + '/public/images/ico/app.ico';

// Windows 任务栏图标与分组依赖 AppUserModelID，必须与打包 appId 一致
if (process.platform === 'win32') {
    app.setAppUserModelId(APP_USER_MODEL_ID);
}

// single instance
const gotTheLock = app.requestSingleInstanceLock()
if (!gotTheLock) {
    console.log("gotTheLock is false, another instance is running")
    app.quit()
} else {
    app.on('second-instance', (event, commandLine, workingDirectory) => {
        if (mainWindow) {
            mainWindow.show();
            if (mainWindow.isMinimized()) {
                mainWindow.restore();
            }
            mainWindow.focus();
        }
    })
}

// Quit when all windows are closed.
app.on('window-all-closed', function () {
    // if (process.platform != 'darwin')
    app.quit();
});

// 仅MAC
// 避免可以启动多个app
app.on('open-file', function (e) {
    // console.log('reopen');
    if (mainWindow) {
        mainWindow.show();
        mainWindow.focus();
    } else {
        openIt();
    }
});

// 仅MAC
// var appIsReady = false;
app.on('activate', function () {
    console.log('activate');
    if (mainWindow) {
        mainWindow.show();
    } else {
        // 有时, 重启电脑会出现这种情况
        // Cannot create BrowserWindow before app is ready
        // 很可能app.on('ready')还没有出现, 但是ready后肯定有mainWindow了
        // 所以, 这一段注释掉
        // openIt();
    }
});

// DB
const DB = {
  init: function () {
    const me = this;
    const db = require('./src/db_main');

    // 前端发来消息
    // m = {token: token, method: 'insert, findOne', dbname: 'notes', params: {username: "life"}};
    ipc.on('db-exec', function (event, m) {
      // me._token2Sender[m.token] = event.sender;
      db.exec(m, function (ret) {
        // console.log('main called ret:');
        // console.log(ret);
        if (ret && ret.ret) {
          ret.ret = JSON.stringify(ret.ret);
        }
        event.sender.send('db-exec-ret', ret);
      });
    });

    /**
     * 前端发消息过来说可以初始化了
     * @param  {<Event>} event
     * @param  {Object} params {
     curUser: <User> 是当前用户
     dbPath: string 是用户的dbPath
     dataBasePath: string 所有数据的基地址
     * }
     */
    ipc.on('db-init', function (event, params) {
      db.init(params.curUser, params.dbPath, params.dataBasePath);
    });
  }
};

// This method will be called when Electron has done everything
// initialization and ready for creating browser windows.
app.whenReady().then(openIt);

function removeEvents(win) {
    win.removeAllListeners('closed');
    win.removeAllListeners('focus');
    win.removeAllListeners('blur');
    win.removeAllListeners('close');
}

function close(e, force) {
    console.log('close:', force);
    if (mainWindow) {
        mainWindow.hide();
        e && e.preventDefault();
        mainWindow.webContents.send('closeWindow');
    } else {
        app.quit();
    }
}

function bindEvents(win) {
    mainWindow = win;

    // Emitted when the window is closed.
    win.on('closed', function () {
        console.log('closed');
        // Dereference the window object, usually you would store windows
        // in an array if your app supports multi windows, this is the time
        // when you should delete the corresponding element.
        win = null;
    });

    win.on('focus', function () {
        console.log('focus');
        // ipc.send('focusWindow'); mainProcess没有该方法
        if (win && win.webContents)
            win.webContents.send('focusWindow');
    });
    win.on('blur', function () {
        console.log('blur');
        if (win && win.webContents)
            win.webContents.send('blurWindow');
    });

    // 以前的关闭是真关闭, 现是是假关闭了
    // 关闭,先保存数据
    win.on('close', function (e) {
        // windows支持tray, 点close就是隐藏
        if (process.platform.toLowerCase().indexOf('win') === 0) { // win32
            win.hide();
            e.preventDefault();
            return;
        }

        // mac 在docker下quit;
        // linux直接点x linux不支持Tray
        close(e, false);
    });

}

function themeFilePath() {
    return path.join(app.getPath('appData'), 'leanote', 'theme.json');
}

function initTheme() {
    // 同步读取，供 note.html 首屏在渲染前拿到已保存主题
    ipc.on('theme-get', (event) => {
        let theme = null;
        try {
            const doc = JSON.parse(fs.readFileSync(themeFilePath(), 'utf8'));
            if (doc && typeof doc.theme === 'string') theme = doc.theme;
        } catch (e) {
            // 没有保存过主题
        }
        event.returnValue = theme;
    });
    ipc.on('theme-set', (event, theme) => {
        try {
            const file = themeFilePath();
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(file, JSON.stringify({ theme: String(theme || '') }));
        } catch (e) {
            console.error('save theme failed', e);
        }
    });
}

function openIt() {
    // 数据库
    DB.init();
    clipboardMain.init();

    // 主题持久化：打包后 public/config.js 在 asar 内只读，改存用户数据目录
    initTheme();

    // 协议
    leanoteProtocol.init();

    let mainWindow = new BrowserWindow({
        width: 1200,
        height: 720,
        frame: process.platform !== 'darwin',
        transparent: false,
        autoHideMenuBar: true,
        icon: WINDOW_ICON,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false // https://github.com/electron/electron/issues/27961
        }
    })

    // 代码调试阶段——启动直接打开控制台
    if (isDebugMode) {
        mainWindow.webContents.openDevTools();
    }

    console.log('load: file://' + __dirname + '/note.html');

    // and load the index.html of the app.
    mainWindow.loadURL('file://' + __dirname + '/note.html');

    bindEvents(mainWindow);

    // 前端发来可以关闭了
    ipc.on('quit-app', function (event, arg) {
        console.log('get quit-app request');
        if (mainWindow) {
            mainWindow.destroy();
            mainWindow = null;
        } else {
            app.quit();
        }
    });

    // open login.html and note.html
    ipc.on('openUrl', function (event, arg) {
        console.log('openUrl', arg);

        // if (appIcon) {
        //     appIcon.destroy()
        // }

        arg.webPreferences = arg.webPreferences === undefined ? {} : arg.webPreferences;
        arg.webPreferences.nodeIntegration = true;
        arg.webPreferences.contextIsolation = false;
        if (WINDOW_ICON) {
            arg.icon = WINDOW_ICON;
        }

      const html = arg.html;
      const everWindow = mainWindow;
      const win2 = new BrowserWindow(arg);
      win2.loadURL('file://' + __dirname + '/' + html);
        mainWindow = win2;

        // remove all events then close it
        removeEvents(everWindow);
        everWindow.close();

        if (html.indexOf('note.html') >= 0) {
            bindEvents(mainWindow)
        }
    });

    pdfMain.init();

    function show() {
        if (mainWindow) {
            mainWindow.show();
            mainWindow.restore();
            mainWindow.focus();
            mainWindow.webContents.send('focusWindow');
        } else {
            app.quit();
        }
    }

    // tray只要实例化一次
    // tray在windows下可能会有两个, 原因不明, 当注销后再启动
  let trayShowed = false;
  ipc.on('show-tray', function (event, arg) {
        if (trayShowed) {
            return;
        }
        trayShowed = true;

        if (process.platform === 'linux') {
            return;
        }

        console.log('show tray')

        appIcon = new Tray(__dirname + '/public/images/tray/' + (process.platform === 'darwin' ? 'trayTemplate.png' : 'tray.png'))
      const contextMenu = Menu.buildFromTemplate([
        {
          label: arg.Open, click: function () {
            show();
          }
        },
        {
          label: arg.Close, click: function () {
            close(null, true);
          }
        },
      ]);
      appIcon.setToolTip('Leanote');
        // appIcon.setTitle('Leanote');
        // appIcon.setContextMenu(contextMenu);

        appIcon.on('click', function (e) {
            show();
            // e.preventDefault();
        });
        appIcon.on('right-click', function () {
            appIcon.popUpContextMenu(contextMenu);
        });

    });

}
