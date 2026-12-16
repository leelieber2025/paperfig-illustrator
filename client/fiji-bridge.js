/* Fiji process bridge for PaperFig for Illustrator. See LICENSE. */
(function (root) {
  'use strict';

  var nodeRequire = (typeof window !== 'undefined' && window.require) ||
    (typeof require === 'function' && require);
  var fs = nodeRequire ? nodeRequire('fs') : null;
  var path = nodeRequire ? nodeRequire('path') : null;
  var os = nodeRequire ? nodeRequire('os') : null;
  var childProcess = nodeRequire ? nodeRequire('child_process') : null;

  var MAX_OUTPUT = 65536;


  function requireNode() {
    if (!fs || !path || !childProcess) {
      throw new Error('Node.js is unavailable. Confirm --enable-nodejs in the CEP manifest.');
    }
  }

  function exists(filePath) {
    try { return fs.statSync(filePath); } catch (error) { return null; }
  }

  function expandHome(value) {
    if (!value || value.charAt(0) !== '~' || !os) { return value; }
    if (value.length > 1 && value.charAt(1) !== '/' && value.charAt(1) !== '\\') { return value; }
    return path.join(os.homedir(), value.slice(1).replace(/^[\\/]/, ''));
  }

  function cleanPath(value) {
    var result = String(value || '').replace(/^\s+|\s+$/g, '');
    if ((result.charAt(0) === '"' && result.charAt(result.length - 1) === '"') ||
        (result.charAt(0) === "'" && result.charAt(result.length - 1) === "'")) {
      result = result.slice(1, -1);
    }
    return expandHome(result);
  }

  /* 1.2.9: Fiji ships the Jaunch launcher (fiji-<os>-<arch>) since 2025; Fiji-Latest has no
   * ImageJ-* launcher, and Apple silicon bundles only fiji-macos-arm64. Prefer the native arch. */
  function archOrder(list) {
    var arch = (typeof process !== 'undefined' && process.arch) || '';
    return list.slice().sort(function (a, b) {
      var ra = a.indexOf(arch) !== -1 ? 0 : 1, rb = b.indexOf(arch) !== -1 ? 0 : 1;
      return ra - rb;
    });
  }

  function executableNames(platform) {
    platform = platform || process.platform;
    if (platform === 'win32') {
      return archOrder(['fiji-windows-x64.exe', 'fiji-windows-arm64.exe']).concat(['ImageJ-win64.exe', 'ImageJ-win32.exe', 'ImageJ.exe', 'Fiji.exe']);
    }
    if (platform === 'darwin') {
      return archOrder(['Contents/MacOS/fiji-macos-arm64', 'Contents/MacOS/fiji-macos-x64']).concat([
        'Contents/MacOS/fiji-macos-universal', 'Contents/MacOS/fiji-macos',
        'Contents/MacOS/ImageJ-macosx', 'ImageJ-macosx'
      ]);
    }
    return archOrder(['fiji-linux-x64', 'fiji-linux-arm64']).concat(['ImageJ-linux64', 'ImageJ-linux32', 'ImageJ']);
  }

  /* Jaunch (fiji-<os>-<arch>) is not the legacy ImageJ-* launcher. On Fiji 2025
   * stable, `-macro` is read as a macro filename (macros\-macro) and the macro aborts;
   * on Fiji Latest, `--headless <macro>` runs nothing. `--run` on the Jaunch executable
   * does not run a Groovy script. See macroModes() and launchSpec(). */
  function isJaunchLauncher(executable) {
    return /^fiji-(windows|macos|linux)/i.test(String(executable || '').split(/[\\/]/).pop());
  }

  function launcherArgs(executable, mode, file) {
    var jaunch = isJaunchLauncher(executable);
    if (mode === 'script') {
      if (jaunch) {
        throw new Error('Jaunch does not run Groovy via --run. Use launchSpec() to start bundled Java.');
      }
      return ['--ij2', '--headless', '--console', '--run', file];
    }
    /* Legacy ImageJ-* prints macro output with --console -macro. On the Jaunch
     * exe, -batch is the form most builds accept (runMacro picks a mode per install). */
    return jaunch ? ['-batch', file] : ['--headless', '--console', '-macro', file];
  }

  /* An ImageJ macro string expression for any text. Fiji on Java 8 reads a .ijm
   * file in the system code page (GBK on Chinese Windows), so UTF-8 text such as
   * a Chinese folder name is garbled. Non-ASCII characters go through
   * fromCharCode(), which reads the same in every code page. */
  function ijString(value) {
    var s = String(value == null ? '' : value);
    var parts = [];
    var lit = '';
    var codes = [];
    var i;
    var c;
    function flushLit() {
      if (lit) { parts.push('"' + lit + '"'); lit = ''; }
    }
    function flushCodes() {
      while (codes.length) { parts.push('fromCharCode(' + codes.splice(0, 64).join(',') + ')'); }
    }
    for (i = 0; i < s.length; i += 1) {
      c = s.charCodeAt(i);
      if (c >= 0x20 && c <= 0x7e) {
        flushCodes();
        lit += c === 0x5c ? '\\\\' : (c === 0x22 ? '\\"' : s.charAt(i));
      } else {
        flushLit();
        codes.push(c);
      }
    }
    flushLit();
    flushCodes();
    return parts.length ? parts.join(' + ') : '""';
  }

  function isAsciiPath(value) {
    return /^[\x20-\x7e]*$/.test(String(value || ''));
  }

  /* Folder for files whose path goes to Fiji on the command line (macro copies,
   * the raw service script). Both Windows launchers garble non-ASCII arguments on
   * Java 8, so a macro under C:\Users\<Chinese name>\AppData\Local\Temp is
   * not found. When the temp folder is not ASCII, use an ASCII shared folder. */
  var asciiRootCache = '';
  function asciiWorkRoot() {
    var tmp = os.tmpdir();
    var env = (typeof process !== 'undefined' && process.env) || {};
    var candidates;
    var i;
    var dir;
    var probe;
    if (isAsciiPath(tmp)) { return tmp; }
    if (asciiRootCache && exists(asciiRootCache)) { return asciiRootCache; }
    if (process.platform === 'win32') {
      candidates = [
        env.ProgramData || env.PROGRAMDATA || env.ALLUSERSPROFILE,
        env.PUBLIC,
        (env.SystemDrive || env.SYSTEMDRIVE || 'C:') + '\\'
      ];
    } else {
      candidates = ['/tmp', '/var/tmp'];
    }
    for (i = 0; i < candidates.length; i += 1) {
      if (!candidates[i] || !isAsciiPath(candidates[i])) { continue; }
      dir = path.join(candidates[i], 'PaperFig', 'tmp');
      try {
        fs.mkdirSync(dir, { recursive: true });
        probe = path.join(dir, '.probe-' + Date.now().toString(36) + Math.random().toString(36).slice(2));
        fs.writeFileSync(probe, '1');
        fs.unlinkSync(probe);
        asciiRootCache = dir;
        return dir;
      } catch (ignore) {}
    }
    return tmp;
  }

  /* Plugin-override notices and the JDK_JAVA_OPTIONS echo bury the real error. */
  function quiet(text) {
    return String(text || '')
      .replace(/^[ \t]*(\[INFO\] Overriding |NOTE: Picked up JDK_JAVA_OPTIONS|Picked up JDK_JAVA_OPTIONS|OpenJDK 64-Bit Server VM warning: (ignoring option PermSize|Using incremental CMS)).*(\r?\n|$)/gm, '')
      .replace(/^\s+|\s+$/g, '');
  }

  function outputText(stdout, stderr) {
    var parts = [];
    var a = quiet(stdout);
    var b = quiet(stderr);
    if (a) { parts.push(a); }
    if (b) { parts.push(b); }
    return parts.join('\n');
  }

  /* Appended to a copy of the macro. ImageJ does not run lines after exit() or a
   * failed open(), so this file is absent when the macro fails. A wrapper that
   * calls runMacro() and then writes the marker still runs after exit(). */
  function macroWithMarker(source, marker, markerFile) {
    var text = String(source || '');
    var markerPath = String(markerFile || '').replace(/\\/g, '/');
    if (text.length && text.charAt(text.length - 1) !== '\n') { text += '\n'; }
    text += 'File.saveString(' + ijString(marker) + ', ' + ijString(markerPath) + ');\n';
    return text;
  }

  function fijiInstallRoot(executable) {
    var dir = path.dirname(path.resolve(String(executable || '')));
    var start = dir;
    var i;
    var parent;
    var jars;
    for (i = 0; i < 5; i += 1) {
      jars = exists(path.join(dir, 'jars'));
      if (jars && jars.isDirectory()) { return dir; }
      parent = path.dirname(dir);
      if (parent === dir) { break; }
      dir = parent;
    }
    return start;
  }

  function javaArchScore(filePath) {
    var p = String(filePath || '').replace(/\\/g, '/').toLowerCase();
    var arch = String((typeof process !== 'undefined' && process.arch) || '').toLowerCase();
    var wantArm = arch === 'arm64' || arch === 'aarch64';
    var want64 = arch === 'x64' || arch === 'x86_64';
    var arm = p.indexOf('arm64') !== -1 || p.indexOf('aarch64') !== -1;
    var x64 = p.indexOf('x64') !== -1 || p.indexOf('win64') !== -1 || p.indexOf('amd64') !== -1 || p.indexOf('x86_64') !== -1;
    if (wantArm) { return (arm ? 2 : 0) - (x64 && !arm ? 3 : 0); }
    if (want64) { return (x64 ? 2 : 0) - (arm ? 3 : 0); }
    return 0;
  }

  function javaExeName() {
    return process.platform === 'win32' ? 'java.exe' : 'java';
  }

  /* <root>/.../<jdk>/bin/java[.exe]. The folder name changes between releases. */
  function scanJava(root) {
    var javaName = javaExeName();
    var rootStat = exists(root);
    var found = [];
    var seen = {};
    var skip = { bin: 1, lib: 1, libs: 1, jmods: 1, include: 1, man: 1, legal: 1, conf: 1 };
    function walk(dir, depth) {
      var key;
      var names;
      var i;
      var child;
      var st;
      var bin;
      if (depth > 8) { return; }
      try { key = fs.realpathSync(dir); } catch (ignore) { key = dir; }
      if (seen[key]) { return; }
      seen[key] = true;
      bin = path.join(dir, 'bin', javaName);
      st = exists(bin);
      if (st && st.isFile()) { found.push(bin); }
      try { names = fs.readdirSync(dir); } catch (ignoreRead) { return; }
      for (i = 0; i < names.length; i += 1) {
        if (skip[names[i]]) { continue; }
        child = path.join(dir, names[i]);
        try { st = fs.statSync(child); } catch (ignoreSt) { continue; }
        if (st.isDirectory()) { walk(child, depth + 1); }
      }
    }
    if (!rootStat || !rootStat.isDirectory()) { return ''; }
    walk(root, 0);
    if (!found.length) { return ''; }
    found.sort(function (a, b) {
      var d = javaArchScore(b) - javaArchScore(a);
      if (d) { return d; }
      return a.length - b.length;
    });
    return found[0];
  }

  /* Fiji.app/java/<platform>/<jdk>. The SciJava app-launcher also downloads Java here. */
  function findBundledJava(home) {
    return scanJava(path.join(home, 'java'));
  }

  function javaInHome(dir) {
    var names = [path.join(dir, 'bin', javaExeName())];
    var i;
    var st;
    if (process.platform === 'darwin') { names.push(path.join(dir, 'Contents', 'Home', 'bin', 'java')); }
    for (i = 0; i < names.length; i += 1) {
      st = exists(names[i]);
      if (st && st.isFile()) { return names[i]; }
    }
    return '';
  }

  /* jvm-dir in <app>/config/jaunch/fiji.cfg: the Java Fiji last chose. */
  function cfgJavaDir(home) {
    var files = [path.join(home, 'config', 'jaunch', 'fiji.cfg'), path.join(home, 'fiji.cfg')];
    var i;
    var text;
    var m;
    for (i = 0; i < files.length; i += 1) {
      try { text = fs.readFileSync(files[i], 'utf8'); } catch (ignore) { continue; }
      m = /^\s*jvm[.-]dir\s*=\s*(.+?)\s*$/m.exec(text);
      if (m) { return cleanPath(m[1]); }
    }
    return '';
  }

  /* JDKs that cjdk downloaded. Jaunch lists these in jvm.toml (jvm.root-paths). */
  function cjdkRoots() {
    var env = (typeof process !== 'undefined' && process.env) || {};
    var home = os ? os.homedir() : '';
    var roots = [];
    if (env.CJDK_CACHE_DIR) { roots.push(env.CJDK_CACHE_DIR); }
    if (env.XDG_CACHE_HOME) { roots.push(path.join(env.XDG_CACHE_HOME, 'cjdk')); }
    if (process.platform === 'win32') {
      if (env.LOCALAPPDATA) { roots.push(path.join(env.LOCALAPPDATA, 'cjdk', 'cache')); }
      if (env.USERPROFILE) { roots.push(path.join(env.USERPROFILE, 'AppData', 'Local', 'cjdk', 'cache')); }
    } else if (process.platform === 'darwin') {
      if (home) { roots.push(path.join(home, 'Library', 'Caches', 'cjdk')); }
    } else if (home) {
      roots.push(path.join(home, '.cache', 'cjdk'));
    }
    return roots;
  }

  /* Java for the raw service on Jaunch, in the order Jaunch itself searches:
   * fiji.cfg, the bundled Fiji.app/java, jpackage lib/runtime, JAVA_HOME,
   * the cjdk download cache, then java on PATH. */
  function findJava(home) {
    var env = (typeof process !== 'undefined' && process.env) || {};
    var checked = [];
    var seen = {};
    var hit = '';
    var i;
    var dirs;
    var roots;
    var candidate;
    var st;
    function note(label) {
      if (!seen[label]) { seen[label] = true; checked.push(label); }
    }
    function tryHome(dir) {
      if (hit || !dir) { return; }
      note(dir);
      hit = javaInHome(dir);
    }
    function tryScan(dir) {
      if (hit || !dir) { return; }
      note(dir);
      hit = scanJava(dir);
    }
    tryHome(cfgJavaDir(home));
    tryScan(path.join(home, 'java'));
    tryHome(path.join(home, 'lib', 'runtime'));
    tryHome(env.JAVA_HOME ? cleanPath(env.JAVA_HOME) : '');
    roots = cjdkRoots();
    for (i = 0; i < roots.length; i += 1) { tryScan(roots[i]); }
    if (!hit) {
      dirs = String(env.PATH || env.Path || '').split(path.delimiter);
      note('PATH');
      for (i = 0; i < dirs.length && !hit; i += 1) {
        if (!dirs[i]) { continue; }
        candidate = path.join(cleanPath(dirs[i]), javaExeName());
        st = exists(candidate);
        if (st && st.isFile()) { hit = candidate; }
      }
    }
    return { path: hit, checked: checked };
  }

  function nativeLibDir(home) {
    var arch = (typeof process !== 'undefined' && process.arch) || '';
    var names = {
      win32: { x64: 'win64', arm64: 'win-arm64', ia32: 'win32' },
      darwin: { x64: 'macos64', arm64: 'macos-arm64' },
      linux: { x64: 'linux64', arm64: 'linux-arm64', ia32: 'linux32' }
    };
    var name = names[process.platform] && names[process.platform][arch];
    var dir = name ? path.join(home, 'lib', name) : '';
    var st = dir ? exists(dir) : null;
    return st && st.isDirectory() ? dir : '';
  }

  /* Java 9+ reads JDK_JAVA_OPTIONS and Java 8 ignores it, so these opens from
   * Fiji's jvm settings are safe for whichever Java is found. */
  var ADD_OPENS = [
    'java.base/java.lang', 'java.base/java.lang.invoke', 'java.base/java.lang.reflect',
    'java.base/java.net', 'java.base/java.nio', 'java.base/java.time', 'java.base/java.util',
    'java.base/java.util.concurrent.atomic', 'java.base/sun.nio.ch', 'java.base/sun.util.calendar',
    'java.desktop/sun.awt', 'java.desktop/java.awt', 'java.desktop/javax.swing',
    'java.desktop/sun.swing', 'java.desktop/com.sun.java.swing'
  ];

  function jdkJavaOptions() {
    var env = (typeof process !== 'undefined' && process.env) || {};
    var opts = ADD_OPENS.map(function (m) { return '--add-opens=' + m + '=ALL-UNNAMED'; }).join(' ');
    return env.JDK_JAVA_OPTIONS ? env.JDK_JAVA_OPTIONS + ' ' + opts : opts;
  }

  function wildcardClasspath(home) {
    return [
      path.join(home, 'jars', '*'),
      path.join(home, 'jars', 'bio-formats', '*'),
      path.join(home, 'plugins', '*')
    ].join(path.delimiter);
  }

  /* Java heap for a direct Java start. Jaunch and the ImageJ launcher take it from
   * the Fiji memory setting (Edit > Options > Memory), else 75% of RAM. */
  function heapOption(home) {
    var files = [path.join(home, 'config', 'jaunch', 'fiji.cfg'), path.join(home, 'fiji.cfg'), path.join(home, 'ImageJ.cfg')];
    var i;
    var text;
    var m;
    var mb;
    for (i = 0; i < files.length; i += 1) {
      try { text = fs.readFileSync(files[i], 'utf8'); } catch (ignore) { continue; }
      m = /^\s*max-heap\s*=\s*['"]?(\d+)\s*([kmgtKMGT%]?)/m.exec(text) || /-Xmx(\d+)([kmgtKMGT]?)/.exec(text);
      if (m) {
        if (m[2] === '%') {
          if (os && os.totalmem) { return '-Xmx' + Math.max(256, Math.floor(os.totalmem() / 1048576 * Number(m[1]) / 100)) + 'm'; }
          continue;
        }
        return '-Xmx' + m[1] + (m[2] ? m[2].toLowerCase() : 'm');
      }
    }
    if (!os || !os.totalmem) { return ''; }
    mb = Math.floor(os.totalmem() / 1048576 * 0.75);
    return mb > 256 ? '-Xmx' + mb + 'm' : '';
  }

  /* org.scijava.launcher.ClassLauncher (app-launcher jar) ships with Jaunch-era Fiji.
   * A tree that has ImageJ jars but no app-launcher starts net.imagej.Main directly. */
  function hasClassLauncher(home) {
    var names;
    try { names = fs.readdirSync(path.join(home, 'jars')); } catch (ignore) { return true; }
    if (names.some(function (n) { return /^app-launcher-.*\.jar$/i.test(n); })) { return true; }
    return !names.some(function (n) { return /^imagej-2.*\.jar$/i.test(n); });
  }

  /* Start Fiji's own Java the way Jaunch does: its -D settings, the add-opens list
   * (JDK_JAVA_OPTIONS; Java 8 ignores it), the jars class path, then net.imagej.Main.
   * Without the add-opens, Java 21 stops with "No _hooks field found in ij.IJ". */
  function javaSpec(resolved, tail) {
    var home = fijiInstallRoot(resolved);
    var jarsStat = exists(path.join(home, 'jars'));
    var java;
    var libDir;
    var heap;
    var args;
    if (!jarsStat || !jarsStat.isDirectory()) {
      throw new Error('Fiji jars folder was not found for ' + resolved + '.');
    }
    java = findJava(home);
    if (!java.path) {
      throw new Error('No Java was found for Fiji. Checked: ' + java.checked.join('; ') + '. Install Fiji with its bundled Java, or set JAVA_HOME.');
    }
    libDir = nativeLibDir(home);
    heap = heapOption(home);
    args = [
      '-Djava.awt.headless=true',
      '-Dimagej.dir=' + home,
      '-Dij.dir=' + home,
      '-Dfiji.dir=' + home,
      '-Dplugins.dir=' + home,
      '-Dscijava.app.directory=' + home,
      '-Dfiji.executable=' + resolved,
      '-Dij.executable=' + resolved,
      '-Dscijava.context.strict=false',
      '-Dpython.cachedir.skip=true'
    ];
    if (libDir) { args.push('-Djava.library.path=' + libDir, '-Djna.library.path=' + libDir); }
    if (heap) { args.push(heap); }
    args.push('-cp', wildcardClasspath(home));
    if (hasClassLauncher(home)) { args.push('org.scijava.launcher.ClassLauncher'); }
    args.push('net.imagej.Main');
    return {
      command: java.path,
      args: args.concat(tail),
      env: { JDK_JAVA_OPTIONS: jdkJavaOptions() }
    };
  }

  /* ImageJ-win64.exe next to a Jaunch launcher (Fiji 2025 stable ships both). */
  function siblingLegacy(resolved) {
    var dir = path.dirname(resolved);
    var names = process.platform === 'win32' ? ['ImageJ-win64.exe'] :
      (process.platform === 'darwin' ? ['ImageJ-macosx'] : ['ImageJ-linux64']);
    var i;
    var st;
    for (i = 0; i < names.length; i += 1) {
      st = exists(path.join(dir, names[i]));
      if (st && st.isFile()) { return path.join(dir, names[i]); }
    }
    return '';
  }

  /* 1.3.3: Fiji releases disagree on which command line runs a macro.
   *   ImageJ-win64 (all builds):   --headless --console -macro <m> <arg>   and  -batch <m> <arg>
   *   Jaunch on Fiji 2025 stable:  --headless <m>  and  -batch <m>   (-macro exits 1)
   *   Jaunch on Fiji Latest (Java 21): --headless <m> exits 0 without running the macro
   *     (the 1.3.2 failure); -batch <m> works.
   *   Fiji's Java + net.imagej.Main --headless -macro <m> <arg>: every Jaunch build tested,
   *     with console output and a real exit code.
   * So PaperFig tries the modes below in order, keeps the first one whose macro wrote
   * the success marker, and remembers it per Fiji install. */
  var MACRO_MODE_LABELS = {
    'java-macro': 'Fiji Java --headless -macro',
    'java-batch': 'Fiji Java -batch',
    'jaunch-batch': 'launcher -batch',
    'jaunch-headless': 'launcher --headless',
    'legacy-macro': 'launcher --headless --console -macro',
    'legacy-batch': 'launcher -batch',
    'sibling-legacy': 'ImageJ launcher --headless --console -macro'
  };

  function macroModes(executable) {
    var resolved = path.resolve(String(executable || ''));
    var modes = [];
    var jars;
    if (!isJaunchLauncher(resolved)) { return ['legacy-macro', 'legacy-batch']; }
    jars = exists(path.join(fijiInstallRoot(resolved), 'jars'));
    if (jars && jars.isDirectory()) { modes.push('java-macro', 'java-batch'); }
    modes.push('jaunch-batch', 'jaunch-headless');
    if (siblingLegacy(resolved)) { modes.push('sibling-legacy'); }
    return modes;
  }

  function macroSpec(executable, mode, file) {
    var resolved = path.resolve(String(executable || ''));
    switch (mode) {
      case 'java-macro': return javaSpec(resolved, ['--headless', '-macro', file]);
      case 'java-batch': return javaSpec(resolved, ['-batch', file]);
      case 'jaunch-batch': return { command: resolved, args: ['-batch', file] };
      case 'jaunch-headless': return { command: resolved, args: ['--headless', file] };
      case 'legacy-macro': return { command: resolved, args: ['--headless', '--console', '-macro', file] };
      case 'legacy-batch': return { command: resolved, args: ['-batch', file] };
      case 'sibling-legacy': return { command: siblingLegacy(resolved), args: ['--headless', '--console', '-macro', file] };
      default: throw new Error('Unknown Fiji macro mode: ' + mode);
    }
  }

  /* How to start a macro or the raw Groovy service for this executable.
   * Macros: the remembered (or first) mode from macroModes().
   * Jaunch Groovy: Fiji's Java + net.imagej.Main --headless --run. Fiji Latest
   *   rejects --ij2 / --console there, and --run on the Jaunch exe does not run the script.
   * Legacy ImageJ-*: the executable with --ij2 --headless --console --run. */
  function launchSpec(executable, mode, file) {
    var resolved = path.resolve(String(executable || ''));
    var known;
    if (mode === 'script') {
      if (isJaunchLauncher(resolved)) { return javaSpec(resolved, ['--headless', '--run', file]); }
      return { command: resolved, args: launcherArgs(resolved, mode, file) };
    }
    known = knownMode(resolved);
    return macroSpec(resolved, known ? known.mode : macroModes(resolved)[0], file);
  }

  function findInDirectory(dir) {
    var names = executableNames(), bases = [dir], i, j, nested, st;
    /* New macOS layout: Fiji/Fiji.app (and an outer Fiji.app holding a nested Fiji.app). */
    if (process.platform === 'darwin') { bases.push(path.join(dir, 'Fiji.app')); }
    /* Launcher name first, folder second: a nested Jaunch fiji-* beats an outer legacy ImageJ-*. */
    for (i = 0; i < names.length; i += 1) {
      for (j = 0; j < bases.length; j += 1) {
        nested = path.join(bases[j], names[i]);
        st = exists(nested);
        if (st && st.isFile()) { return path.resolve(nested); }
      }
    }
    return '';
  }

  function resolveExecutable(inputPath) {
    requireNode();
    var candidate = cleanPath(inputPath);
    var stat;
    var found;

    if (!candidate) { throw new Error('Enter a Fiji path first.'); }
    stat = exists(candidate);
    if (stat && stat.isFile()) { return path.resolve(candidate); }

    if (stat && stat.isDirectory()) {
      found = findInDirectory(candidate);
      if (found) { return found; }
    }
    throw new Error('No Fiji/ImageJ executable found at: ' + candidate);
  }

  function candidateRoots() {
    var home = os ? os.homedir() : '';
    var env = process.env || {};
    if (process.platform === 'win32') {
      return [
        env.FIJI_HOME,
        env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Fiji'),
        env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Fiji.app'),
        env.PROGRAMFILES && path.join(env.PROGRAMFILES, 'Fiji'),
        env.PROGRAMFILES && path.join(env.PROGRAMFILES, 'Fiji.app'),
        env['PROGRAMFILES(X86)'] && path.join(env['PROGRAMFILES(X86)'], 'Fiji.app'),
        home && path.join(home, 'Fiji'),
        home && path.join(home, 'Fiji.app'),
        home && path.join(home, 'Desktop', 'Fiji'),
        home && path.join(home, 'Desktop', 'Fiji.app')
      ];
    }
    if (process.platform === 'darwin') {
      return [
        env.FIJI_HOME,
        '/Applications/Fiji', '/Applications/Fiji.app',
        home && path.join(home, 'Applications', 'Fiji'),
        home && path.join(home, 'Applications', 'Fiji.app')
      ];
    }
    return [
      env.FIJI_HOME,
      '/opt/Fiji', '/opt/Fiji.app', '/opt/fiji/Fiji.app', '/usr/local/Fiji.app',
      home && path.join(home, 'Fiji'),
      home && path.join(home, 'Fiji.app'),
      home && path.join(home, 'Applications', 'Fiji.app')
    ];
  }

  function detectCandidates() {
    requireNode();
    var roots = candidateRoots();
    var found = [];
    var seen = {};
    var i;
    var resolved;
    for (i = 0; i < roots.length; i += 1) {
      if (!roots[i]) { continue; }
      try {
        resolved = resolveExecutable(roots[i]);
        if (!seen[resolved]) { seen[resolved] = true; found.push(resolved); }
      } catch (ignore) {}
    }
    return found;
  }

  /* Remembered macro mode per Fiji install, keyed by launcher and jars folder
   * timestamps so a Fiji update probes again. */
  var modeMemo = {};
  var modeProbes = {};
  var MODE_STORE_PREFIX = 'paperfig_fiji_mode:';

  function modeStore() {
    try {
      if (root.localStorage) { return root.localStorage; }
      if (typeof window !== 'undefined' && window.localStorage) { return window.localStorage; }
    } catch (ignore) {}
    return null;
  }

  function modeKey(resolved) {
    var st = exists(resolved);
    var jars = exists(path.join(fijiInstallRoot(resolved), 'jars'));
    return resolved.toLowerCase() + '|' + (st ? Math.round(st.mtimeMs || 0) + ':' + st.size : '') + '|' + (jars ? Math.round(jars.mtimeMs || 0) : '');
  }

  function knownMode(resolved) {
    var key = modeKey(resolved);
    var store;
    var saved = '';
    if (modeMemo[key]) { return modeMemo[key]; }
    store = modeStore();
    try { saved = store ? String(store.getItem(MODE_STORE_PREFIX + key) || '') : ''; } catch (ignore) { saved = ''; }
    if (saved && macroModes(resolved).indexOf(saved) !== -1) {
      modeMemo[key] = { mode: saved, verified: false };
      return modeMemo[key];
    }
    return null;
  }

  function rememberMode(resolved, mode) {
    var key = modeKey(resolved);
    var store = modeStore();
    modeMemo[key] = { mode: mode, verified: true };
    try { if (store) { store.setItem(MODE_STORE_PREFIX + key, mode); } } catch (ignore) {}
  }

  function forgetMode(resolved) {
    var key = modeKey(resolved);
    var store = modeStore();
    delete modeMemo[key];
    try { if (store) { store.removeItem(MODE_STORE_PREFIX + key); } } catch (ignore) {}
  }

  function killTree(proc) {
    try {
      if (typeof process !== 'undefined' && process.platform === 'win32' && proc.pid) {
        childProcess.spawn('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { windowsHide: true });
        return;
      }
      proc.kill('SIGKILL');
    } catch (ignore) {
      try { proc.kill(); } catch (ignore2) {}
    }
  }

  var CLASS_VERSION_JAVA = { 52: 8, 53: 9, 54: 10, 55: 11, 56: 12, 57: 13, 58: 14, 59: 15, 60: 16, 61: 17, 62: 18, 63: 19, 64: 20, 65: 21, 66: 22, 67: 23, 68: 24, 69: 25 };

  /* "UnsupportedClassVersionError ... class file version 65.0": the Java found is
   * older than the one this Fiji was built for (Fiji Latest needs Java 21). */
  function recommendedJava(home) {
    var text = '';
    var m;
    try { text = fs.readFileSync(path.join(home, 'config', 'jaunch', 'fiji.toml'), 'utf8'); } catch (ignore) { return 0; }
    m = /java-version-recommended=(?:1\.)?(\d+)/.exec(text);
    return m ? Number(m[1]) : 0;
  }

  function javaTooOldError(text, javaPath, home) {
    var m = /UnsupportedClassVersionError[\s\S]*?class file version (\d+)/.exec(String(text || ''));
    var need;
    if (!m) { return null; }
    need = CLASS_VERSION_JAVA[Number(m[1])] || (Number(m[1]) - 44);
    /* The first class that fails may be older than Fiji itself (the launcher jar is
     * Java 11); Fiji's Jaunch config names the Java it was built for. */
    need = Math.max(need, home ? recommendedJava(home) : 0);
    return new Error('This Fiji needs Java ' + need + ' or newer, but PaperFig started ' + (javaPath || 'an older Java') +
      '. Point JAVA_HOME at Java ' + need + ' or newer, or install Fiji with its bundled Java.');
  }

  var SUPPORTED_FIJI = 'Fiji for Windows from July 2023 onward: ImageJ-win64.exe (Java 8), or fiji-windows-x64.exe with its bundled Java 8 or 21, or a no-Java Fiji with JAVA_HOME set to Java 21.';

  /* One launch of a macro copy that ends with a marker write. Always resolves with
   * an outcome; success is the marker file (any launcher) or the marker on the
   * console (legacy launchers). */
  function attemptMacro(resolved, mode, source, macroArgument, options) {
    var marker = options.successMarker ? String(options.successMarker) : 'SCI_BITMAP_OK';
    var timeoutMs = options.timeoutMs;
    var stamp = Date.now().toString(36) + Math.random().toString(36).slice(2);
    var workRoot;
    var copyFile = '';
    var markerFile = '';
    var spec;
    var args;

    function cleanupTemps() {
      if (copyFile) { try { fs.unlinkSync(copyFile); } catch (ignoreCopy) {} }
      if (markerFile) { try { fs.unlinkSync(markerFile); } catch (ignoreMarker) {} }
    }

    try {
      /* The macro path goes on the command line: keep it ASCII (Java 8 garbles
       * non-ASCII arguments on Chinese Windows). */
      workRoot = asciiWorkRoot();
      copyFile = path.join(workRoot, 'paperfig-fiji-' + stamp + '.ijm');
      markerFile = path.join(workRoot, 'paperfig-fiji-' + stamp + '.marker');
      fs.writeFileSync(copyFile, macroWithMarker(source, marker, markerFile), 'utf8');
      spec = macroSpec(resolved, mode, copyFile);
    } catch (prepError) {
      cleanupTemps();
      return Promise.resolve({ ok: false, mode: mode, prepError: prepError, stdout: '', stderr: '', code: null });
    }
    args = spec.args.slice();
    if (macroArgument !== undefined && macroArgument !== null && String(macroArgument) !== '') {
      args.push(String(macroArgument));
    }

    return new Promise(function (resolve) {
      var stdout = '';
      var stderr = '';
      var settled = false;
      var timer;
      var poller;
      var graceTimer;
      var proc;

      function markerHit() {
        var body = '';
        try { body = fs.readFileSync(markerFile, 'utf8'); } catch (ignore) { body = ''; }
        return body.indexOf(marker) !== -1;
      }

      function finish(extra) {
        var hit;
        var consoleHit;
        var out;
        if (settled) { return; }
        settled = true;
        clearTimeout(timer);
        clearInterval(poller);
        clearTimeout(graceTimer);
        hit = markerHit();
        cleanupTemps();
        consoleHit = !isJaunchLauncher(spec.command) && /^(legacy|sibling)/.test(mode) &&
          (stdout + '\n' + stderr).indexOf(marker) !== -1;
        if (hit && stdout.indexOf(marker) === -1) { stdout += (stdout ? '\n' : '') + marker; }
        out = { ok: hit || consoleHit, mode: mode, command: spec.command, home: fijiInstallRoot(resolved), stdout: stdout, stderr: stderr, code: null, signal: null };
        Object.keys(extra || {}).forEach(function (k) { out[k] = extra[k]; });
        resolve(out);
      }

      try {
        proc = childProcess.spawn(spec.command, args, {
          cwd: options.cwd || workRoot,
          env: spec.env ? Object.assign({}, options.env || process.env, spec.env) : (options.env || process.env),
          windowsHide: true
        });
      } catch (error) {
        finish({ spawnError: error });
        return;
      }

      timer = setTimeout(function () {
        killTree(proc);
        finish({ timedOut: true });
      }, timeoutMs);

      /* A macro that wrote its marker is done. Give Fiji a moment to exit on its
       * own, then end it, so a JVM that stays up does not hold the panel. */
      poller = setInterval(function () {
        if (settled || graceTimer || !exists(markerFile)) { return; }
        clearInterval(poller);
        graceTimer = setTimeout(function () {
          if (settled) { return; }
          killTree(proc);
          finish({ code: 0, lingered: true });
        }, options.lingerMs > 0 ? options.lingerMs : 8000);
      }, 300);

      proc.stdout.on('data', function (chunk) { stdout = (stdout + chunk.toString()).slice(-MAX_OUTPUT); });
      proc.stderr.on('data', function (chunk) { stderr = (stderr + chunk.toString()).slice(-MAX_OUTPUT); });
      proc.on('error', function (error) { finish({ spawnError: error }); });
      proc.on('close', function (code, signal) { finish({ code: code, signal: signal }); });
    });
  }

  function outcomeError(outcome) {
    var tooOld;
    if (outcome.prepError) { return outcome.prepError; }
    if (outcome.spawnError) { return outcome.spawnError; }
    tooOld = javaTooOldError(outcome.stdout + '\n' + outcome.stderr, outcome.command, outcome.home);
    if (tooOld) { return tooOld; }
    if (outcome.timedOut) { return new Error('Fiji timed out after ' + outcome.timeoutMs + ' ms.'); }
    /* The ImageJ launcher reports a failed macro with a non-zero exit. */
    if (/^(legacy|sibling)/.test(outcome.mode) && outcome.code !== 0 && outcome.code !== null) {
      return new Error('Fiji exited with code ' + outcome.code + '. ' + outputText(outcome.stdout, outcome.stderr));
    }
    return new Error('Fiji macro did not finish (no success marker, exit ' + outcome.code + '). ' + outputText(outcome.stdout, outcome.stderr));
  }

  function outcomeResult(resolved, outcome) {
    return { code: outcome.code, signal: outcome.signal, stdout: outcome.stdout, stderr: outcome.stderr, executable: resolved, mode: outcome.mode };
  }

  /* Try each mode with a probe macro until one writes the marker. */
  function selectMode(resolved, probe) {
    var modes = macroModes(resolved);
    var tried = [];
    var outcomes = [];
    var i = 0;
    var key = modeKey(resolved);
    var shared = !probe;
    var run;
    probe = probe || { source: 'print("SCI_BITMAP_PONG");\n', argument: null, marker: 'SCI_BITMAP_PONG', timeoutMs: 120000 };
    if (shared && modeProbes[key]) { return modeProbes[key]; }
    function next() {
      var mode;
      if (i >= modes.length) {
        var specific = null;
        outcomes.forEach(function (o) {
          if (specific) { return; }
          var e = outcomeError(o);
          if (/^This Fiji needs Java|^No Java was found for Fiji|^Fiji jars folder was not found/.test(e.message)) { specific = e; }
        });
        if (specific) { throw specific; }
        var details = outcomes.map(function (o) {
          var text = o.prepError ? o.prepError.message : (o.spawnError ? o.spawnError.message :
            (o.timedOut ? 'timed out' : 'exit ' + o.code + (outputText(o.stdout, o.stderr) ? ': ' + outputText(o.stdout, o.stderr) : '')));
          return MACRO_MODE_LABELS[o.mode] + ' - ' + text.slice(0, 400);
        }).join('\n');
        throw new Error('Fiji could not run a PaperFig macro with any launch method (tried: ' + tried.join('; ') + ').\nSupported: ' + SUPPORTED_FIJI + '\n' + details);
      }
      mode = modes[i];
      i += 1;
      tried.push(MACRO_MODE_LABELS[mode]);
      return attemptMacro(resolved, mode, probe.source, probe.argument, { successMarker: probe.marker, timeoutMs: probe.timeoutMs })
        .then(function (outcome) {
          outcome.timeoutMs = probe.timeoutMs;
          if (outcome.ok) {
            rememberMode(resolved, mode);
            return { mode: mode, verified: true, outcome: outcome };
          }
          outcomes.push(outcome);
          /* Java too old for this Fiji: the launcher modes would hit the same Java
           * (or open Jaunch's download dialog), so stop here. */
          if (javaTooOldError(outcome.stdout + '\n' + outcome.stderr, outcome.command)) { throw outcomeError(outcome); }
          return next();
        });
    }
    run = Promise.resolve().then(next);
    if (shared) {
      modeProbes[key] = run;
      run.then(function () { delete modeProbes[key]; }, function () { delete modeProbes[key]; });
    }
    return run;
  }

  function runScriptOnce(resolvedExecutable, resolvedMacro, macroArgument, options, timeoutMs) {
    var spec;
    var args;
    try { spec = launchSpec(resolvedExecutable, 'script', resolvedMacro); } catch (prepError) { return Promise.reject(prepError); }
    args = spec.args.slice();
    if (macroArgument !== undefined && macroArgument !== null && String(macroArgument) !== '') { args.push(String(macroArgument)); }
    return new Promise(function (resolve, reject) {
      var stdout = '';
      var stderr = '';
      var settled = false;
      var proc;
      var timer;
      try {
        proc = childProcess.spawn(spec.command, args, {
          cwd: options.cwd || path.dirname(resolvedMacro),
          env: spec.env ? Object.assign({}, options.env || process.env, spec.env) : (options.env || process.env),
          windowsHide: true
        });
      } catch (error) { reject(error); return; }
      timer = setTimeout(function () {
        if (settled) { return; }
        settled = true;
        killTree(proc);
        reject(new Error('Fiji timed out after ' + timeoutMs + ' ms.'));
      }, timeoutMs);
      proc.stdout.on('data', function (chunk) { stdout = (stdout + chunk.toString()).slice(-MAX_OUTPUT); });
      proc.stderr.on('data', function (chunk) { stderr = (stderr + chunk.toString()).slice(-MAX_OUTPUT); });
      proc.on('error', function (error) {
        if (settled) { return; }
        settled = true;
        clearTimeout(timer);
        reject(error);
      });
      proc.on('close', function (code, signal) {
        var combined = stdout + '\n' + stderr;
        if (settled) { return; }
        settled = true;
        clearTimeout(timer);
        if (code === 0 || (options.successMarker ? combined.indexOf(options.successMarker) !== -1 : /SCI_BITMAP_PONG|SCI_[A-Z0-9_]+_OK/.test(combined))) {
          resolve({ code: code, signal: signal, stdout: stdout, stderr: stderr, executable: resolvedExecutable });
        } else {
          reject(javaTooOldError(combined, spec.command, fijiInstallRoot(resolvedExecutable)) || new Error('Fiji exited with code ' + code + '. ' + outputText(stdout, stderr)));
        }
      });
    });
  }

  function runMacro(executable, macroPath, macroArgument, options) {
    requireNode();
    options = options || {};
    var resolvedExecutable;
    var resolvedMacro;
    var macroStat;
    var rawTimeout = Number(options.timeoutMs);
    var timeoutMs = (isFinite(rawTimeout) && rawTimeout > 0) ? rawTimeout : 120000;
    var source;
    var known;
    var attemptOptions;

    try {
      resolvedExecutable = resolveExecutable(executable);
    } catch (resolveError) {
      return Promise.reject(resolveError);
    }
    resolvedMacro = path.resolve(cleanPath(macroPath));
    macroStat = exists(resolvedMacro);
    if (!macroStat || !macroStat.isFile()) {
      return Promise.reject(new Error('Macro not found: ' + resolvedMacro));
    }
    if (options.script) { return runScriptOnce(resolvedExecutable, resolvedMacro, macroArgument, options, timeoutMs); }
    try { source = fs.readFileSync(resolvedMacro, 'utf8'); } catch (readError) { return Promise.reject(readError); }
    attemptOptions = { successMarker: options.successMarker, timeoutMs: timeoutMs, cwd: options.cwd, env: options.env, lingerMs: options.lingerMs };

    function runWith(choice) {
      return attemptMacro(resolvedExecutable, choice.mode, source, macroArgument, attemptOptions).then(function (outcome) {
        outcome.timeoutMs = timeoutMs;
        if (outcome.ok) {
          if (!choice.verified) { rememberMode(resolvedExecutable, choice.mode); }
          return outcomeResult(resolvedExecutable, outcome);
        }
        /* The first mode, or one saved in an earlier session, may not work with this
         * Fiji (or Fiji was updated in place). Probe once; a mode verified in this session is trusted, so a
         * macro that fails on its own is reported, not retried. */
        if (!choice.verified && !outcome.timedOut) {
          forgetMode(resolvedExecutable);
          return selectMode(resolvedExecutable, null).then(function (fresh) {
            if (fresh.mode === choice.mode) { throw outcomeError(outcome); }
            return attemptMacro(resolvedExecutable, fresh.mode, source, macroArgument, attemptOptions).then(function (again) {
              again.timeoutMs = timeoutMs;
              if (again.ok) { return outcomeResult(resolvedExecutable, again); }
              /* The probe macro ran in this mode but the real one did not: report it. */
              throw outcomeError(again);
            });
          });
        }
        throw outcomeError(outcome);
      });
    }

    /* No saved mode: run the real macro with the first mode, unverified. When that
     * mode works (the usual case) no extra Fiji start is spent on a probe. */
    known = knownMode(resolvedExecutable);
    return runWith(known || { mode: macroModes(resolvedExecutable)[0], verified: false, first: true });
  }

  /* Test connection detects the launch mode again, using ping.ijm as the probe. */
  function testConnection(executable, pingMacroPath) {
    var resolved;
    var source;
    try {
      requireNode();
      resolved = resolveExecutable(executable);
      source = fs.readFileSync(path.resolve(cleanPath(pingMacroPath)), 'utf8');
    } catch (error) {
      return Promise.reject(error);
    }
    forgetMode(resolved);
    return selectMode(resolved, { source: source, argument: 'SCI_BITMAP_TEST', marker: 'SCI_BITMAP_PONG', timeoutMs: 120000 })
      .then(function (choice) {
        var combined = choice.outcome.stdout + '\n' + choice.outcome.stderr;
        if (combined.indexOf('SCI_BITMAP_PONG') === -1) {
          throw new Error('Fiji launched, but the ping response was not found.');
        }
        return {
          ok: true,
          executable: resolved,
          mode: choice.mode,
          message: 'Connected to Fiji/ImageJ.',
          output: combined
        };
      });
  }

  root.SciBitmapFiji = {
    detectCandidates: detectCandidates,
    resolveExecutable: resolveExecutable,
    executableNames: executableNames,
    isJaunchLauncher: isJaunchLauncher,
    launcherArgs: launcherArgs,
    launchSpec: launchSpec,
    macroModes: macroModes,
    macroSpec: macroSpec,
    knownMode: knownMode,
    forgetMode: forgetMode,
    selectMode: selectMode,
    tryMacroMode: function (executable, mode, source, argument, options) {
      var o = Object.assign({ timeoutMs: 120000 }, options || {});
      return attemptMacro(path.resolve(String(executable || '')), mode, String(source || ''), argument, o);
    },
    supportedFiji: SUPPORTED_FIJI,
    javaVersionError: function (text, javaPath, executable) {
      return javaTooOldError(text, javaPath, executable ? fijiInstallRoot(path.resolve(String(executable))) : '');
    },
    fijiInstallRoot: fijiInstallRoot,
    findBundledJava: findBundledJava,
    findJava: findJava,
    ijString: ijString,
    isAsciiPath: isAsciiPath,
    asciiWorkRoot: asciiWorkRoot,
    outputText: outputText,
    macroWithMarker: macroWithMarker,
    testConnection: testConnection,
    runMacro: runMacro,
    runScript: function(executable,script,options){var opts=Object.assign({},options||{},{script:true});return runMacro(executable,script,null,opts);}
  };
}(this));
