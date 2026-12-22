/* Durable linked-file paths. Avoid Downloads/Desktop/cloud folders and OS temp.
 * See LICENSE. */
(function (root) {
  'use strict';

  function req(name) {
    if (root && typeof root.require === 'function') { return root.require(name); }
    return require(name);
  }

  function isSlowRelinkDir(dir) {
    var n = String(dir || '').replace(/\\/g, '/').toLowerCase();
    if (!n) { return true; }
    if (/(^|\/)downloads(\/|$)/.test(n)) { return true; }
    if (/(^|\/)desktop(\/|$)/.test(n)) { return true; }
    if (n.indexOf('/onedrive') >= 0 || n.indexOf('/dropbox') >= 0 || n.indexOf('/google drive') >= 0) { return true; }
    /* 1.2.9: macOS iCloud Drive / File Provider cloud folders and Windows iCloudDrive. */
    if (n.indexOf('/library/mobile documents/') >= 0 || /\/library\/mobile documents$/.test(n)) { return true; }
    if (n.indexOf('/library/cloudstorage/') >= 0 || n.indexOf('/googledrive') >= 0 || n.indexOf('/icloud') >= 0) { return true; }
    if (n.indexOf('/下载') >= 0 || n.indexOf('/桌面') >= 0) { return true; }
    return false;
  }

  function durableFallbackDir() {
    var fs = req('fs');
    var path = req('path');
    var os = req('os');
    var base;
    var env = (typeof process !== 'undefined' && process.env) ? process.env : {};
    try {
      if (env.LOCALAPPDATA) {
        base = path.join(env.LOCALAPPDATA, 'paperfig-out');
      } else if (env.XDG_DATA_HOME) {
        base = path.join(env.XDG_DATA_HOME, 'paperfig-out');
      } else {
        base = path.join(os.homedir(), 'paperfig-out');
      }
    } catch (ignore) {
      base = path.join(os.homedir(), 'paperfig-out');
    }
    if (!fs.existsSync(base)) { fs.mkdirSync(base, { recursive: true }); }
    return base;
  }

  /* 1.2.9: macOS os.tmpdir() is /var/folders/... while ExtendScript reports /private/var/...
   * Resolve symlinks (nearest existing ancestor) before comparing paths. */
  function realPathLoose(p) {
    var fs = req('fs');
    var path = req('path');
    var abs = path.resolve(String(p || '')), tail = [], parent;
    for (;;) {
      try { return tail.length ? path.join.apply(path, [fs.realpathSync(abs)].concat(tail)) : fs.realpathSync(abs); }
      catch (ignore) {}
      parent = path.dirname(abs);
      if (parent === abs) { return path.resolve(String(p || '')); }
      tail.unshift(path.basename(abs));
      abs = parent;
    }
  }

  function isUnder(child, parent, sep) {
    var c = String(child || '');
    var p = String(parent || '');
    var plat = (typeof process !== 'undefined' && process.platform) ? process.platform : '';
    if (plat === 'win32' || plat === 'darwin') {
      c = c.toLowerCase();
      p = p.toLowerCase();
    }
    return c === p || c.indexOf(p.charAt(p.length - 1) === sep ? p : p + sep) === 0;
  }

  function durableOutputPath(sourcePath, ext, options) {
    var fs = req('fs');
    var path = req('path');
    var os = req('os');
    options = options || {};
    var dir = path.dirname(sourcePath);
    var base = path.basename(sourcePath, path.extname(sourcePath));
    if (options.mode === 'document' && options.docPath && String(options.docPath).indexOf('session:') !== 0) {
      try {
        var docDir = path.dirname(String(options.docPath));
        if (docDir && fs.existsSync(docDir)) {
          var besideDoc = path.join(docDir, 'paperfig-out');
          if (!fs.existsSync(besideDoc)) { fs.mkdirSync(besideDoc, { recursive: true }); }
          fs.accessSync(besideDoc, fs.constants ? fs.constants.W_OK : 2);
          return path.join(besideDoc, base + '_sci_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7) + ext);
        }
      } catch (ignoreDocDir) {}
    }
    var temp = path.resolve(os.tmpdir());
    var resolved = path.resolve(dir);
    var realTemp = realPathLoose(temp);
    var realDir = realPathLoose(resolved);
    var isEphemeral = isUnder(resolved, temp, path.sep) || isUnder(realDir, realTemp, path.sep) ||
      isUnder(realDir, temp, path.sep) || isUnder(resolved, realTemp, path.sep);
    var useFallback = isEphemeral || isSlowRelinkDir(resolved) || isSlowRelinkDir(realDir);
    if (!useFallback) {
      try { fs.accessSync(dir, fs.constants ? fs.constants.W_OK : 2); }
      catch (ignore) { useFallback = true; }
    }
    if (useFallback) { dir = durableFallbackDir(); }
    return path.join(dir, base + '_sci_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7) + ext);
  }

  /* Write a sibling partial, then rename over the destination. A crash keeps the previous file. */
  function writeJsonAtomic(filePath, value) {
    var fs = req('fs');
    var text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
    var pid = (typeof process !== 'undefined' && process.pid) ? process.pid : 0;
    var partial = filePath + '.' + pid + '.' + Date.now() + '.' + Math.random().toString(36).slice(2, 7) + '.partial';
    var fd = fs.openSync(partial, 'w');
    try {
      fs.writeSync(fd, text, 0, 'utf8');
      if (typeof fs.fsyncSync === 'function') { fs.fsyncSync(fd); }
    } catch (writeErr) {
      try { fs.closeSync(fd); } catch (ignoreC) {}
      try { fs.unlinkSync(partial); } catch (ignoreU) {}
      throw writeErr;
    }
    fs.closeSync(fd);
    var lastErr = null;
    for (var attempt = 0; attempt < 3; attempt += 1) {
      try {
        fs.renameSync(partial, filePath);
        return;
      } catch (renameErr) {
        lastErr = renameErr;
        if (!(renameErr && (renameErr.code === 'EPERM' || renameErr.code === 'EBUSY'))) { break; }
      }
    }
    try { fs.unlinkSync(partial); } catch (ignoreU2) {}
    throw lastErr;
  }

  var api = {
    isSlowRelinkDir: isSlowRelinkDir,
    durableFallbackDir: durableFallbackDir,
    durableOutputPath: durableOutputPath,
    realPathLoose: realPathLoose,
    writeJsonAtomic: writeJsonAtomic
  };
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  if (root) { root.PaperFigOutput = api; }
})(typeof window !== 'undefined' ? window : global);
