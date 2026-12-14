(function() {
  var vditor = null;
  var ready = false;
  var pending = "";
  var desiredTheme = null;
  var host = null;
  var previewTimer = null;

  function isDarkTheme() {
    var root = document.documentElement;
    if (root.classList.contains("ui-dark")) return true;
    var theme = typeof Config !== "undefined" && Config.theme ? Config.theme : "";
    return /^(night|black|pebbles_night|water_night|volumn)$/.test(theme);
  }

  function cdnBase() {
    return new URL("public/vditor", window.location.href).href.replace(/\/$/, "");
  }

  function isMarkdownActive() {
    if (!host || getComputedStyle(host).display === "none") return false;
    if (typeof Note !== "undefined" && Note.cache && Note.curNoteId && Note.cache[Note.curNoteId]) {
      return !!Note.cache[Note.curNoteId].IsMarkdown;
    }
    return true;
  }

  function updatePreview() {
    var target = document.getElementById("preview-contents");
    if (!target) return;
    var html = vditor && ready ? vditor.getHTML() : "";
    target.innerHTML = "<div>" + html + "</div>";
  }

  function schedulePreview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(updatePreview, 150);
  }

  function applyReadOnly() {
    if (!vditor || !ready || !host) return;
    if (host.classList.contains("read-only")) vditor.disabled();
    else vditor.enable();
  }

  function applyTheme(theme) {
    desiredTheme = theme === "dark" ? "dark" : "classic";
    if (vditor && ready) {
      vditor.setTheme(desiredTheme, desiredTheme === "dark" ? "dark" : "light",
        desiredTheme === "dark" ? "github-dark" : "github");
    }
  }

  /* ---------- Ctrl+F find ---------- */

  function createFindBar() {
    if (!host || document.getElementById("mdFindBar")) return;
    var bar = document.createElement("div");
    bar.id = "mdFindBar";
    bar.setAttribute("role", "search");
    bar.innerHTML =
      '<input id="mdFindInput" type="text" placeholder="在笔记中查找" autocomplete="off" spellcheck="false">' +
      '<span id="mdFindCount">0/0</span>' +
      '<button type="button" data-act="prev" title="上一个">&#8593;</button>' +
      '<button type="button" data-act="next" title="下一个">&#8595;</button>' +
      '<button type="button" data-act="close" title="关闭">&#215;</button>';
    host.appendChild(bar);

    var field = bar.querySelector("#mdFindInput");
    var count = bar.querySelector("#mdFindCount");
    var matches = [];
    var index = -1;
    var query = "";

    function root() {
      return host.querySelector("#vditor .vditor-ir .vditor-reset") ||
        host.querySelector("#vditor .vditor-ir");
    }

    function buildIndex() {
      var rootEl = root();
      matches = [];
      query = field.value || "";
      if (!rootEl || !query) {
        count.textContent = "0/0";
        return { text: "", segs: [] };
      }
      var walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, null);
      var segs = [];
      var text = "";
      var node;
      while ((node = walker.nextNode())) {
        var value = node.nodeValue || "";
        if (!value) continue;
        segs.push({ node: node, start: text.length, end: text.length + value.length });
        text += value;
      }
      var haystack = text.toLowerCase();
      var needle = query.toLowerCase();
      var pos = 0;
      while ((pos = haystack.indexOf(needle, pos)) !== -1) {
        matches.push(pos);
        pos += Math.max(needle.length, 1);
      }
      if (!matches.length) count.textContent = "0/0";
      return { text: text, segs: segs };
    }

    function locate(index, segs) {
      for (var i = 0; i < segs.length; i++) {
        var s = segs[i];
        if (index >= s.start && index <= s.end) {
          return { node: s.node, offset: Math.min(index - s.start, s.node.nodeValue.length) };
        }
      }
      var last = segs[segs.length - 1];
      return last ? { node: last.node, offset: last.node.nodeValue.length } : null;
    }

    function makeRange(start, end, segs) {
      var s = locate(start, segs);
      var e = locate(end, segs);
      if (!s || !e) return null;
      try {
        var range = document.createRange();
        range.setStart(s.node, s.offset);
        range.setEnd(e.node, e.offset);
        return range;
      } catch (err) {
        return null;
      }
    }

    function clearHighlights() {
      try {
        if (window.CSS && CSS.highlights) {
          CSS.highlights.delete("leanote-find");
          CSS.highlights.delete("leanote-find-current");
        }
      } catch (e) {}
    }

    function setHighlights(idx, current) {
      if (!window.CSS || !CSS.highlights || typeof Highlight === "undefined") return false;
      try {
        var ranges = [];
        for (var i = 0; i < matches.length; i++) {
          var r = makeRange(matches[i], matches[i] + query.length, idx.segs);
          if (r) ranges.push(r);
        }
        if (ranges.length) CSS.highlights.set("leanote-find", new Highlight(...ranges));
        else CSS.highlights.delete("leanote-find");
        if (current >= 0 && ranges[current]) {
          CSS.highlights.set("leanote-find-current", new Highlight(ranges[current]));
        } else {
          CSS.highlights.delete("leanote-find-current");
        }
        return true;
      } catch (e) {
        return false;
      }
    }

    function selectAt(i, idx) {
      if (!matches.length) { count.textContent = "0/0"; return; }
      index = (i + matches.length) % matches.length;
      var range = makeRange(matches[index], matches[index] + query.length, idx.segs);
      if (!range) return;
      setHighlights(idx, index);
      try {
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        var el = range.startContainer.parentElement;
        if (el && el.scrollIntoView) el.scrollIntoView({ block: "center", inline: "nearest" });
      } catch (e) {}
      count.textContent = (index + 1) + "/" + matches.length;
    }

    function search() {
      var idx = buildIndex();
      clearHighlights();
      if (matches.length) {
        setHighlights(idx, 0);
        selectAt(0, idx);
      }
    }

    function open() {
      if (!isMarkdownActive()) return;
      bar.classList.add("open");
      field.focus();
      field.select();
      if (field.value) search();
    }

    function close() {
      bar.classList.remove("open");
      clearHighlights();
      if (vditor && ready) vditor.focus();
    }

    field.addEventListener("input", search);
    bar.addEventListener("keydown", function(e) {
      if (e.key === "Enter") {
        e.preventDefault();
        var idx = buildIndex();
        if (!matches.length) return;
        selectAt(index + (e.shiftKey ? -1 : 1), idx);
      } else if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
    });
    bar.querySelectorAll("button").forEach(function(btn) {
      btn.addEventListener("mousedown", function(e) { e.preventDefault(); });
      btn.addEventListener("click", function() {
        var act = btn.getAttribute("data-act");
        if (act === "close") { close(); return; }
        var idx = buildIndex();
        if (!matches.length) return;
        selectAt(index + (act === "prev" ? -1 : 1), idx);
      });
    });

    document.addEventListener("keydown", function(e) {
      var key = e.key || "";
      if ((e.ctrlKey || e.metaKey) && !e.altKey &&
          (key === "f" || key === "F" || e.keyCode === 70) &&
          isMarkdownActive()) {
        e.preventDefault();
        e.stopPropagation();
        open();
      }
    }, true);
  }

  /* ---------- public MD API ---------- */

  window.MD = window.MD || {};
  MD.setContent = function(content) {
    pending = content || "";
    if (vditor && ready) {
      vditor.setValue(pending, true);
      pending = "";
      schedulePreview();
      if (document.getElementById("mdFindBar") &&
          document.getElementById("mdFindBar").classList.contains("open")) {
        var field = document.getElementById("mdFindInput");
        if (field) field.dispatchEvent(new Event("input"));
      }
    }
  };
  MD.getContent = function() {
    return vditor && ready ? vditor.getValue() : pending;
  };
  MD.insertLink = function(link, text, isImage) {
    link = link || "";
    var label = text || "";
    var md = isImage ? "![" + label + "](" + link + ")" : "[" + (label || link) + "](" + link + ")";
    if (vditor && ready) {
      vditor.insertValue(md, true);
      schedulePreview();
    } else {
      pending += md;
    }
  };
  MD.clearUndo = function() {
    if (vditor && ready) vditor.clearStack();
  };
  MD.focus = function() {
    if (vditor && ready) vditor.focus();
  };
  MD.onResize = function() {};
  MD.resize = function() {};
  MD.toggleToAce = function() {};
  MD.toggleToLight = function() {};
  MD.setModeName = function() {};
  MD.changeAceKeyboardMode = function() {};
  MD.setTheme = function(theme) {
    applyTheme(theme);
  };
  window.MarkdownEditor = {
    refreshPreview: function() {
      if (vditor && ready) schedulePreview();
    }
  };

  function init() {
    host = document.getElementById("mdEditor");
    if (!host || host.querySelector("#vditor")) return;
    if (typeof Vditor === "undefined") {
      console.error("Vditor not loaded");
      return;
    }

    var mount = document.createElement("div");
    mount.id = "vditor";
    host.appendChild(mount);
    createFindBar();

    try {
      vditor = new Vditor(mount, {
        cdn: cdnBase(),
        mode: "ir",
        value: pending,
        height: "100%",
        minHeight: 200,
        placeholder: "开始写 Markdown…",
        lang: "zh_CN",
        icon: "ant",
        theme: isDarkTheme() ? "dark" : "classic",
        cache: { enable: false },
        counter: { enable: false },
        resize: { enable: false },
        link: { isOpen: false },
        outline: { enable: false, position: "left" },
        toolbar: [
          "headings", "bold", "italic", "strike", "|",
          "list", "ordered-list", "check", "quote", "line", "code", "inline-code",
          "link", "table", "|", "undo", "redo", "|", "outline", "fullscreen"
        ],
        preview: {
          delay: 120,
          hljs: { enable: true, lineNumber: false, style: "github" },
          markdown: {
            sanitize: true,
            toc: false,
            mark: true,
            footnotes: true,
            gfmAutoLink: true
          },
          theme: { current: isDarkTheme() ? "dark" : "light" }
        },
        input: function() {
          schedulePreview();
        },
        after: function() {
          ready = true;
          host.classList.add("vditor-ready");
          if (pending) {
            vditor.setValue(pending, true);
            pending = "";
          }
          if (desiredTheme) applyTheme(desiredTheme);
          applyReadOnly();
          // Vditor 初始化时会无条件高亮 outline 按钮，默认收起时同步按钮状态
          var outlineBtn = mount.querySelector('.vditor-toolbar button[data-type="outline"]');
          if (outlineBtn) outlineBtn.classList.remove("vditor-menu--current");
          schedulePreview();
        }
      });
    } catch (e) {
      console.error("Vditor init failed", e);
      mount.remove();
      return;
    }

    new MutationObserver(applyReadOnly).observe(host, { attributes: true, attributeFilter: ["class"] });
    host.addEventListener("paste", function(e) {
      try {
        if (typeof pasteImage === "function") pasteImage(e);
      } catch (err) {
        console.error(err);
      }
    }, true);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
