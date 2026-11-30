/**
 * 主题插件
 */
define(function() {
	var theme = {
		langs: {
			'en-us': {
				'changeTheme': 'Change theme',
			},
			'de-de': {
				'changeTheme': 'Design auswählen',
			},
			'zh-cn': {
				'changeTheme': '主题设置',
			},
			'zh-hk': {
				'changeTheme': '主題設置'
			},
			'ja-jp': {
				'changeTheme': '主題設定'
			}
		},

		// dir => {}
		_themeMap : {
			'default': {
				name: Api.getMsg('default'),
				dir: ''
			}
		},
		_themes: [],
		getThemes: function() {
			var me = this;
			me._themes = [
				me._themeMap['default']
			];

			// 遍历主题目录, 得到主题
			var themeBaePath = __dirname + "/public/themes/themes";
			var dirs = Api.NodeFs.readdirSync(themeBaePath);
			for(var i = 0; i < dirs.length; ++i) {
				var dir = dirs[i]; // 名称
				// 读出配置信息
				var json = Api.commonService.getFileJson(themeBaePath + '/' + dir + '/theme.json');
				if(!json) {
					continue;
				}

				if(json.released === false) { // 还没成功
					continue;
				}

				var themePrefixLang = 'theme.' + dir;
				Api.addLangMsgs(json.langs, themePrefixLang);

				var name = Api.getMsg('name', themePrefixLang);

				if(!name) {
					continue;
				}

				me._themeMap[dir] = {
					name: name, // 主题名称
					dir: dir
				};

				me._themes.push(me._themeMap[dir]);
			}
		},

		// 改变主题
		changeTheme: function (themeDir) {
			var me  = this;
			themeDir || (themeDir = '');
			themeDir = themeDir.toLowerCase();
			if(themeDir && themeDir != 'default') {
				$('#theme').attr('href', 'public/themes/themes/' + themeDir + '/theme.css');
			} else {
				// 删除掉
				$('#theme').attr('href', '');
			}

			// 现代主题通过 html class 启用；旧主题保持原样
			var root = document.documentElement;
			root.classList.remove('ui-modern', 'ui-dark');
			if (themeDir === 'modern-light' || themeDir === 'modern-dark') {
				root.classList.add('ui-modern');
				if (themeDir === 'modern-dark') {
					root.classList.add('ui-dark');
				}
			}

			window.Theme = me;
			Config.theme = themeDir;
			// Vditor 需要单独切主题
			var darkTheme = themeDir === 'modern-dark' ||
				['night', 'black', 'pebbles_night', 'water_night', 'volumn'].indexOf(themeDir) >= 0;
			try {
				if (window.MD && MD.setTheme) {
					MD.setTheme(darkTheme ? 'dark' : 'classic');
				}
			} catch(e) {}
			// 打包后 config.js 在 asar 内只读，主题以用户数据目录为准
			try {
				Api.ipc.send('theme-set', themeDir);
			} catch(e) {}
			var ok = Api.writeConfig(Config);

			// 将其它的不选中
			for(var i in me._themes) {
				var theme = me._themes[i];
				if(theme.dir != themeDir) {
					theme.menu.checked = false;
				} else {
					theme.menu.checked = true;
				}
			}
		},

		// 打开前要执行的
		onOpen: function() {
			var me = this;
			var gui = Api.gui;

			me.getThemes();

			var themeSubmenus = new gui.Menu();
		    for(var i in me._themes) {
		    	(function(curTheme) {
		    		curTheme.menu = new gui.MenuItem({
				        label: curTheme.name,
				        type: 'checkbox',
				        click: function(e) {
				        	// var themeCss = themes[t];
				        	me.changeTheme(curTheme.dir);
				        }
				    });
				   themeSubmenus.append(curTheme.menu);
		    	})(me._themes[i]);
		    }

		    me._themeMenu = new gui.MenuItem({
		    	submenu: themeSubmenus,
		        label: Api.getMsg('plugin.theme.changeTheme'),
		    });
			
		    // 设置
		    Api.setThemeMenu(me._themeMenu);
		},

		// 打开后
		onOpenAfter: function() {
			var me = this;

			// 优先使用用户数据目录里保存的主题；没有再用 config.js
			var saved = null;
			try {
				saved = Api.ipc.sendSync('theme-get');
			} catch(e) {}
			me.changeTheme(saved !== null && saved !== undefined ? saved : (Config.theme || ''));
		},
		// 关闭时需要运行的
		onClose: function() {
		}
	};

	return theme;

});
