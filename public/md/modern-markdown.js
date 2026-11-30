(function() {
  var nodeRequire = window.requireNode || window.require;
  var MarkdownIt = nodeRequire("markdown-it");
  var markdownItEmoji = nodeRequire("markdown-it-emoji");
  var markdownItTaskLists = nodeRequire("markdown-it-task-lists");
  var markdownItFootnote = nodeRequire("markdown-it-footnote");
  var markdownItMark = nodeRequire("markdown-it-mark");
  var markdownItAnchor = nodeRequire("markdown-it-anchor");
  var twemoji = nodeRequire("twemoji");
  var hljs = nodeRequire("highlight.js/lib/common");
  var DOMPurify = nodeRequire("dompurify");
  if (typeof DOMPurify === "function") {
    DOMPurify = DOMPurify(window);
  }

  var PURIFY_CONFIG = {
    ADD_ATTR: ["target"],
    ADD_DATA_URI_TAGS: ["img"],
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|tel|callto|sms|cid|xmpp|leanote|file):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i
  };

  function escapeHtml(str) {
    return (str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function toSlug(text) {
    return (text || "")
      .toLowerCase()
      .replace(/[\s]+/g, "-")
      .replace(/[^\w一-龥\-]/g, "")
      .replace(/\-+/g, "-")
      .replace(/^\-+|\-+$/g, "");
  }

  // Collect TOC headings from token stream
  var tocHeadings = [];

  function tocPlugin(md) {
    md.core.ruler.push("toc_collect", function(state) {
      tocHeadings = [];
      state.tokens.forEach(function(token) {
        if (token.type === "heading_open") {
          var level = parseInt(token.tag.substr(1), 10);
          var text = "";
          var next = state.tokens[state.tokens.indexOf(token) + 1];
          if (next && next.type === "inline") {
            // extract plain text from inline children
            next.children.forEach(function(child) {
              if (child.type === "text") {
                text += child.content;
              } else if (child.type === "code_inline") {
                text += child.content;
              }
            });
          }
          var slug = toSlug(text);
          token.attrSet("id", "md-" + slug);
          tocHeadings.push({ level: level, text: text, id: "md-" + slug });
        }
      });
    });
  }

  var md = new MarkdownIt({
    html: true,
    linkify: true,
    breaks: true,
    typographer: true,
    highlight: function(code, lang) {
      if (lang && hljs.getLanguage(lang)) {
        try {
          return '<pre class="hljs"><code>' +
            hljs.highlight(code, { language: lang, ignoreIllegals: true }).value +
            '</code></pre>';
        } catch (e) {}
      }
      return '<pre class="hljs"><code>' + escapeHtml(code) + '</code></pre>';
    }
  });

  md.use(markdownItEmoji.full || markdownItEmoji);
  md.use(markdownItTaskLists, { enabled: true, label: true, labelAfter: true });
  md.use(markdownItFootnote);
  md.use(markdownItMark);
  md.use(markdownItAnchor, {
    permalink: false,
    slugify: toSlug
  });
  md.use(tocPlugin);

  function ensureTextareaEditor() {
    var editor = document.getElementById("wmd-input");
    if (!editor) return null;
    if (editor.tagName.toLowerCase() === "textarea") return editor;

    var initial = "";
    var sub = document.getElementById("wmd-input-sub");
    if (sub) {
      initial = sub.textContent || "";
    }

    var ta = document.createElement("textarea");
    ta.id = "wmd-input";
    ta.className = editor.className;
    ta.value = initial;
    ta.setAttribute("tabindex", "2");
    editor.parentNode.replaceChild(ta, editor);
    return ta;
  }

  function renderMarkdown(content) {
    tocHeadings = [];
    var html = md.render(content || "");
    try {
      html = twemoji.parse(html, { folder: "svg", ext: ".svg" });
    } catch (e) {}
    return html;
  }

  function buildToc() {
    var nav = document.getElementById("leanoteNavContentMd");
    if (!nav) return;

    if (!tocHeadings.length) {
      nav.innerHTML = '<span style="padding-left:12px;color:#888;">Nothing...</span>';
      return;
    }

    var html = [];
    for (var i = 0; i < tocHeadings.length; i++) {
      var h = tocHeadings[i];
      var indent = (h.level - 1) * 12;
      html.push(
        '<div style="padding-left:' + indent + 'px"><a href="#' +
          escapeHtml(h.id) + '">' +
          escapeHtml(h.text) +
          '</a></div>'
      );
    }
    nav.innerHTML = html.join("");
  }

  function setupTocClick() {
    var nav = document.getElementById("leanoteNavContentMd");
    if (!nav) return;
    nav.addEventListener("click", function(e) {
      var target = e.target;
      if (!target || target.tagName.toLowerCase() !== "a") return;
      e.preventDefault();
      var id = target.getAttribute("href");
      if (!id || id.charAt(0) !== "#") return;
      var h = document.getElementById(id.slice(1));
      if (h && typeof h.scrollIntoView === "function") {
        h.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  }

  function setupFind(input) {
    var host = document.getElementById("mdEditor");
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

    function isMarkdownActive() {
      if (!host || getComputedStyle(host).display === "none") return false;
      if (typeof Note !== "undefined" && Note.cache && Note.curNoteId && Note.cache[Note.curNoteId]) {
        return !!Note.cache[Note.curNoteId].IsMarkdown;
      }
      return true;
    }

    function compute() {
      query = field.value || "";
      matches = [];
      index = -1;
      if (!query) {
        count.textContent = "0/0";
        return;
      }
      var haystack = input.value.toLowerCase();
      var needle = query.toLowerCase();
      var pos = 0;
      while (needle && (pos = haystack.indexOf(needle, pos)) !== -1) {
        matches.push(pos);
        pos += needle.length;
      }
      if (!matches.length) count.textContent = "0/0";
    }

    function scrollTo(pos) {
      var line = input.value.slice(0, pos).split("\n").length;
      var lineHeight = parseFloat(getComputedStyle(input).lineHeight) || 22;
      input.scrollTop = Math.max(0, (line - 3) * lineHeight);
    }

    function selectAt(i) {
      if (!matches.length) {
        count.textContent = "0/0";
        return;
      }
      index = (i + matches.length) % matches.length;
      var start = matches[index];
      var end = start + query.length;
      input.focus();
      input.setSelectionRange(start, end);
      scrollTo(start);
      count.textContent = (index + 1) + "/" + matches.length;
    }

    function searchFromSelection() {
      compute();
      if (!matches.length) return;
      var from = input.selectionEnd || 0;
      var next = 0;
      for (var i = 0; i < matches.length; i++) {
        if (matches[i] >= from) {
          next = i;
          break;
        }
      }
      selectAt(next);
    }

    function open() {
      if (!isMarkdownActive()) return;
      bar.classList.add("open");
      field.focus();
      field.select();
      if (field.value) searchFromSelection();
    }

    function close() {
      bar.classList.remove("open");
      input.focus();
    }

    field.addEventListener("input", searchFromSelection);
    bar.addEventListener("keydown", function(e) {
      if (e.key === "Enter") {
        e.preventDefault();
        if (!matches.length) searchFromSelection();
        else selectAt(index + (e.shiftKey ? -1 : 1));
      } else if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
    });
    bar.querySelectorAll("button").forEach(function(btn) {
      btn.addEventListener("mousedown", function(e) { e.preventDefault(); });
      btn.addEventListener("click", function() {
        var act = btn.getAttribute("data-act");
        if (act === "prev") {
          if (!matches.length) searchFromSelection(); else selectAt(index - 1);
        } else if (act === "next") {
          if (!matches.length) searchFromSelection(); else selectAt(index + 1);
        } else {
          close();
        }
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

  function init() {
    var input = ensureTextareaEditor();
    var preview = document.getElementById("wmd-preview");
    if (!input || !preview) return;

    var doRender = function() {
      preview.innerHTML = DOMPurify.sanitize(renderMarkdown(input.value), PURIFY_CONFIG);
      buildToc();
    };

    function debounce(fn, delay) {
      var timer = null;
      return function() {
        clearTimeout(timer);
        timer = setTimeout(fn, delay);
      };
    }

    var debouncedRender = debounce(doRender, 120);
    input.addEventListener("input", debouncedRender);

    window.MD = window.MD || {};

    window.MD.focus = function() {
      input.focus();
    };

    window.MD.setContent = function(content) {
      input.value = content || "";
      doRender();
    };

    window.MD.getContent = function() {
      return input.value || "";
    };

    window.MD.onResize = function() {};
    window.MD.resize = function() {};
    window.MD.clearUndo = function() {};
    window.MD.toggleToAce = function() {};
    window.MD.toggleToLight = function() {};
    window.MD.setModeName = function() {};
    window.MD.changeAceKeyboardMode = function() {};

    window.MD.insertLink = function(link, text, isImage) {
      link = link || "";
      var start = input.selectionStart || 0;
      var end = input.selectionEnd || start;
      var selected = input.value.substring(start, end);
      var label = text || selected || (isImage ? "image" : "link");
      var inserted = isImage
        ? "![" + label + "](" + link + ")"
        : "[" + label + "](" + link + ")";
      input.setRangeText(inserted, start, end, "end");
      doRender();
      input.focus();
    };

    window.MarkdownEditor = {
      refreshPreview: doRender
    };

    setupTocClick();
    setupFind(input);
    doRender();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
