(function () {
  'use strict';

  var root = document.documentElement;
  var themeToggle = document.querySelector('.theme-toggle');
  var themeColor = document.querySelector('meta[name="theme-color"]');

  function currentTheme() {
    return root.dataset.theme === 'dark' ? 'dark' : 'light';
  }

  function paintThemeControl() {
    var isDark = currentTheme() === 'dark';
    var label = isDark ? '切换为浅色模式' : '切换为深色模式';
    if (themeToggle) {
      themeToggle.setAttribute('aria-label', label);
      themeToggle.setAttribute('title', label);
    }
    if (themeColor) {
      themeColor.setAttribute('content', isDark ? '#0f1627' : '#f6f8fc');
    }
  }

  paintThemeControl();
  if (themeToggle) {
    themeToggle.addEventListener('click', function () {
      var next = currentTheme() === 'dark' ? 'light' : 'dark';
      root.dataset.theme = next;
      try {
        localStorage.setItem('satsuki-theme', next);
      } catch (error) {
        /* Storage can be unavailable on file:// in private windows. */
      }
      paintThemeControl();
    });
  }

  var menuToggle = document.querySelector('.menu-toggle');
  var menuPanel = document.getElementById('site-menu');

  function setMenu(open) {
    if (!menuToggle || !menuPanel) return;
    menuPanel.hidden = !open;
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.classList.toggle('is-open', open);
    menuToggle.setAttribute('aria-label', open ? '关闭站内菜单' : '打开站内菜单');
  }

  if (menuToggle && menuPanel) {
    menuToggle.addEventListener('click', function (event) {
      event.stopPropagation();
      setMenu(menuPanel.hidden);
    });
    menuPanel.addEventListener('click', function (event) {
      if (event.target.closest('a')) setMenu(false);
    });
    document.addEventListener('click', function (event) {
      if (menuPanel.hidden) return;
      if (!menuPanel.contains(event.target) && !menuToggle.contains(event.target)) {
        setMenu(false);
      }
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !menuPanel.hidden) {
        setMenu(false);
        menuToggle.focus();
      }
    });
  }

  var spyLinks = Array.prototype.slice.call(document.querySelectorAll('[data-spy-link]'));
  var sections = [];
  var seenSections = Object.create(null);

  spyLinks.forEach(function (link) {
    var hash = link.getAttribute('href');
    if (!hash || hash.charAt(0) !== '#' || hash.length < 2) return;
    var id = hash.slice(1);
    if (seenSections[id]) return;
    var target = document.getElementById(id);
    if (!target) return;
    seenSections[id] = true;
    sections.push(target);
  });

  // The first sidebar does not contain every section heading, so the links
  // above are not guaranteed to arrive in page order. Sort by document order
  // before using the last item as the bottom-of-page fallback.
  sections.sort(function (first, second) {
    return first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
  });

  if (sections.length) {
    var masthead = document.querySelector('.masthead');
    var tickQueued = false;

    var setActive = function (id) {
      spyLinks.forEach(function (link) {
        var isActive = link.getAttribute('href') === '#' + id;
        link.classList.toggle('is-active', isActive);
        if (isActive) {
          link.setAttribute('aria-current', 'location');
        } else {
          link.removeAttribute('aria-current');
        }
      });
    };

    var updateSpy = function () {
      tickQueued = false;
      var headerHeight = masthead ? masthead.getBoundingClientRect().height : 0;
      var threshold = headerHeight + 36;
      var activeId = sections[0].id;
      sections.forEach(function (section) {
        if (section.getBoundingClientRect().top <= threshold) activeId = section.id;
      });
      var doc = document.documentElement;
      if (window.innerHeight + window.scrollY >= doc.scrollHeight - 4) {
        activeId = sections[sections.length - 1].id;
      }
      setActive(activeId);
    };

    var queueSpyUpdate = function () {
      if (tickQueued) return;
      tickQueued = true;
      window.requestAnimationFrame(updateSpy);
    };

    window.addEventListener('scroll', queueSpyUpdate, { passive: true });
    window.addEventListener('resize', queueSpyUpdate);
    updateSpy();
  }
})();
