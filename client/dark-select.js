/* PaperFig: dark custom dropdown for CEP <select> (avoids white native popup chrome). */
(function () {
  'use strict';
  var openMenu = null;
  var openSelect = null;

  function closeMenu(restoreFocus) {
    var prevSelect = openSelect;
    if (openMenu && openMenu.parentNode) {
      openMenu.parentNode.removeChild(openMenu);
    }
    if (prevSelect) {
      try { prevSelect.setAttribute('aria-expanded', 'false'); } catch (ignoreAria) {}
    }
    openMenu = null;
    openSelect = null;
    if (restoreFocus && prevSelect && prevSelect.focus) {
      try { prevSelect.focus(); } catch (ignoreFocus) {}
    }
  }

  function fireChange(select) {
    var evt;
    try {
      evt = new Event('change', { bubbles: true });
    } catch (err) {
      evt = document.createEvent('HTMLEvents');
      evt.initEvent('change', true, false);
    }
    select.dispatchEvent(evt);
  }

  function placeMenu(menu, select) {
    var rect = select.getBoundingClientRect();
    var pad = 4;
    var width = Math.max(rect.width, 120);
    var left = rect.left;
    var below = window.innerHeight - rect.bottom - pad - 2;
    var above = rect.top - pad - 2;
    var openUp = below < 120 && above > below;
    var maxH = Math.max(72, Math.min(280, openUp ? above : below));
    var top;
    menu.style.minWidth = width + 'px';
    menu.style.maxWidth = Math.max(width, 240) + 'px';
    menu.style.maxHeight = Math.round(maxH) + 'px';
    document.body.appendChild(menu);
    var actualW = menu.offsetWidth || width;
    top = openUp ? Math.max(pad, rect.top - (menu.offsetHeight || maxH) - 2) : rect.bottom + 2;
    if (left + actualW > window.innerWidth - pad) {
      left = Math.max(pad, window.innerWidth - actualW - pad);
    }
    if (left < pad) { left = pad; }
    menu.style.left = Math.round(left) + 'px';
    menu.style.top = Math.round(top) + 'px';
  }

  function openFor(select) {
    closeMenu();
    if (!select || select.disabled || select.multiple) { return; }
    var menu = document.createElement('div');
    menu.className = 'pf-dd-menu';
    menu.setAttribute('role', 'listbox');
    Array.prototype.forEach.call(select.options, function (opt, i) {
      var row = document.createElement('button');
      row.type = 'button';
      row.className = 'pf-dd-option'
        + (opt.disabled ? ' is-disabled' : '')
        + (opt.selected ? ' is-selected' : '');
      row.setAttribute('role', 'option');
      if (opt.selected) { row.setAttribute('aria-selected', 'true'); }
      row.textContent = opt.textContent;
      if (opt.disabled) {
        row.disabled = true;
      } else {
        var choose = function (e) {
          if (e) {
            e.preventDefault();
            e.stopPropagation();
          }
          var chosen = select.options[i];
          var val = '';
          if (chosen) {
            if (chosen.hasAttribute && chosen.hasAttribute('value')) { val = String(chosen.getAttribute('value')); }
            else { val = String(chosen.value || chosen.text || chosen.textContent || ''); }
          }
          select.selectedIndex = i;
          try { select.value = val; } catch (ignoreVal) {}
          if (select.id === 'insetAspectMode') {
            try { select.setAttribute('data-pf-aspect', val); } catch (ignoreAttr) {}
            try { select.setAttribute('data-pf-user-aspect', val); } catch (ignoreUser) {}
            try { select.setAttribute('data-pf-skip-change', '1'); } catch (ignoreSkip) {}
            if (window.__pfAspectChosen) {
              try { window.__pfAspectChosen(select.id, val); } catch (ignoreAspect) {}
            }
          }
          fireChange(select);
          closeMenu(true);
        };
        row.addEventListener('mousedown', function (e) {
          if (e.button !== 0) { return; }
          choose(e);
        });
        row.addEventListener('click', function (e) {
          if (e.detail === 0) { choose(e); }
        });
      }
      menu.appendChild(row);
    });
    placeMenu(menu, select);
    openMenu = menu;
    openSelect = select;
    try { select.setAttribute('aria-expanded', 'true'); } catch (ignoreAria2) {}
  }

  document.addEventListener('mousedown', function (e) {
    var t = e.target;
    if (openMenu && t && !openMenu.contains(t) && t !== openSelect) {
      closeMenu();
    }
    if (e.button !== 0) { return; }
    if (!t || t.tagName !== 'SELECT' || t.disabled || t.multiple) { return; }
    /* Intercept native popup; show dark custom list instead. */
    e.preventDefault();
    e.stopPropagation();
    if (openSelect === t) {
      closeMenu();
      return;
    }
    openFor(t);
  }, true);

  document.addEventListener('keydown', function (e) {
    if ((e.key === 'Escape' || e.keyCode === 27) && openMenu) {
      e.preventDefault();
      closeMenu(true);
    }
  }, true);

  window.addEventListener('resize', function () { closeMenu(false); });
  window.addEventListener('blur', function () { closeMenu(false); });
  document.addEventListener('scroll', function (e) {
    if (!openMenu) { return; }
    if (e && e.target && openMenu.contains(e.target)) { return; }
    closeMenu(false);
  }, true);
  document.addEventListener('paperfig-tab', function () { closeMenu(false); });
})();
