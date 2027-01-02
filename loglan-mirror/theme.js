(function () {
  var STORAGE_KEY = 'lm-theme';
  var root = document.documentElement;

  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    var btn = document.getElementById('lm-theme-toggle');
    if (btn) {
      var isDark = theme === 'dark';
      btn.setAttribute('aria-label', isDark ? 'Switch to light theme' : 'Switch to dark theme');
      btn.setAttribute('title', isDark ? 'Switch to light theme' : 'Switch to dark theme');
      btn.innerHTML = isDark
        ? '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>'
        : '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
    }
  }

  function currentTheme() {
    var saved = null;
    try {
      saved = localStorage.getItem(STORAGE_KEY);
    } catch (_) {}
    if (saved === 'light' || saved === 'dark') return saved;
    return 'dark';
  }

  applyTheme(currentTheme());

  document.addEventListener('DOMContentLoaded', function () {
    applyTheme(root.getAttribute('data-theme') || 'dark');

    var toggleBtn = document.getElementById('lm-theme-toggle');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', function () {
        var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        try {
          localStorage.setItem(STORAGE_KEY, next);
        } catch (_) {}
        applyTheme(next);
      });
    }

    var menuBtn = document.getElementById('lm-menu-toggle');
    var sidebar = document.getElementById('sidebar');
    var backdrop = document.getElementById('lm-nav-backdrop');

    if (menuBtn && sidebar) {
      menuBtn.addEventListener('click', function () {
        document.body.classList.toggle('lm-nav-open');
      });
      if (backdrop) {
        backdrop.addEventListener('click', function () {
          document.body.classList.remove('lm-nav-open');
        });
      }
      sidebar.addEventListener('click', function (e) {
        if (e.target && e.target.closest('a')) {
          document.body.classList.remove('lm-nav-open');
        }
      });
    } else if (menuBtn) {
      menuBtn.style.display = 'none';
    }

    // Highlight active section link in #nav on scroll
    var navLinks = Array.prototype.slice.call(document.querySelectorAll('#nav a[href^="#"]'));
    if (navLinks.length > 0 && 'IntersectionObserver' in window) {
      var targets = navLinks
        .map(function (a) {
          var id = a.getAttribute('href').slice(1);
          var el =
            document.getElementById(id) ||
            document.querySelector('a[name="' + CSS.escape(id) + '"]');
          return el ? { a: a, el: el } : null;
        })
        .filter(Boolean);

      var observer = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              navLinks.forEach(function (l) {
                l.classList.remove('lm-active');
              });
              var match = targets.find(function (t) {
                return t.el === entry.target;
              });
              if (match) match.a.classList.add('lm-active');
            }
          });
        },
        { rootMargin: '-20% 0px -70% 0px' }
      );

      targets.forEach(function (t) {
        observer.observe(t.el);
      });
    }
  });
})();
