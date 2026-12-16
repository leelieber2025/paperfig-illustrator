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

  /* Jaunch (fiji-<os>-<arch>) is not the legacy ImageJ-* launcher.
   * On current Fiji, `-macro` is read as a macro filename (macros\-macro) and the
   * macro aborts. `--run` on the Jaunch executable does not run a Groovy script.
   * Pass the macro path itself. Groovy goes through bundled Java (launchSpec). */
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
    /* Legacy ImageJ-* still prints macro output with --console -macro.
     * Jaunch takes `--headless <macro> [argument]` and does not accept -macro. */
    return jaunch ? ['--headless', file] : ['--headless', '--console', '-macro', file];
  }

  function ijQuote(value) {
    return '"' + String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
  }

  /* Appended to a copy of the macro. ImageJ does not run lines after exit() or a
   * failed open(), so this file is absent when the macro fails. A wrapper that
   * calls runMacro() and then writes the marker still runs after exit(). */
  function macroWithMarker(source, marker, markerFile) {
    var text = String(source || '');
    var markerPath = String(markerFile || '').replace(/\\/g, '/');
    if (text.length && text.charAt(text.length - 1) !== '\n') { text += '\n'; }
    text += 'File.saveString(' + ijQuote(marker) + ', ' + ijQuote(markerPath) + ');\n';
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

  /* Fiji.app/java/<jdk>/bin/java[.exe]. The folder name changes between releases. */
  function findBundledJava(home) {
    var javaName = process.platform === 'win32' ? 'java.exe' : 'java';
    var root = path.join(home, 'java');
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

  function wildcardClasspath(home) {
    return [
      path.join(home, 'jars', '*'),
      path.join(home, 'jars', 'bio-formats', '*'),
      path.join(home, 'plugins', '*')
    ].join(path.delimiter);
  }

  /* How to start a macro or the raw Groovy service for this executable.
   * Jaunch macros: the Jaunch exe, `--headless <macro>`.
   * Jaunch Groovy: bundled java + ClassLauncher + net.imagej.Main --ij2 --headless --run.
   *   `--run` on fiji-windows-x64.exe itself exits 1 and does not run the script.
   * Legacy ImageJ-*: the executable, with --console, and -macro or --ij2 --run. */
  function launchSpec(executable, mode, file) {
    var resolved = path.resolve(String(executable || ''));
    var home;
    var javaBin;
    var jarsStat;
    if (mode === 'script' && isJaunchLauncher(resolved)) {
      home = fijiInstallRoot(resolved);
      jarsStat = exists(path.join(home, 'jars'));
      if (!jarsStat || !jarsStat.isDirectory()) {
        throw new Error('Fiji jars folder was not found for ' + resolved + '.');
      }
      javaBin = findBundledJava(home);
      if (!javaBin) {
        throw new Error('Fiji bundled Java was not found under ' + path.join(home, 'java') + '. Jaunch cannot run the raw service with --run.');
      }
      return {
        command: javaBin,
        args: [
          '-Djava.awt.headless=true',
          '-cp', wildcardClasspath(home),
          'org.scijava.launcher.ClassLauncher',
          'net.imagej.Main',
          '--ij2', '--headless', '--run', file
        ]
      };
    }
    return { command: resolved, args: launcherArgs(resolved, mode, file) };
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

  function runMacro(executable, macroPath, macroArgument, options) {
    requireNode();
    options = options || {};
    var resolvedExecutable = resolveExecutable(executable);
    var resolvedMacro = path.resolve(cleanPath(macroPath));
    var macroStat = exists(resolvedMacro);
    var rawTimeout = Number(options.timeoutMs);
    var timeoutMs = (isFinite(rawTimeout) && rawTimeout > 0) ? rawTimeout : 120000;
    var mode = options.script ? 'script' : 'macro';
    /* Jaunch is a Windows GUI-subsystem exe: pipes stay empty, and the process
     * exits 0 even when the macro fails. The marker file is the success signal. */
    var jaunchMacro = mode === 'macro' && isJaunchLauncher(resolvedExecutable);
    var marker = options.successMarker ? String(options.successMarker) : 'SCI_BITMAP_OK';
    var copyFile = '';
    var markerFile = '';
    var macroToRun = resolvedMacro;
    var spec;
    var args;

    if (!macroStat || !macroStat.isFile()) {
      return Promise.reject(new Error('Macro not found: ' + resolvedMacro));
    }

    function cleanupTemps() {
      if (copyFile) { try { fs.unlinkSync(copyFile); } catch (ignoreCopy) {} }
      if (markerFile) { try { fs.unlinkSync(markerFile); } catch (ignoreMarker) {} }
    }

    try {
      if (jaunchMacro) {
        var stamp = Date.now().toString(36) + Math.random().toString(36).slice(2);
        copyFile = path.join(os.tmpdir(), 'paperfig-fiji-' + stamp + '.ijm');
        markerFile = path.join(os.tmpdir(), 'paperfig-fiji-' + stamp + '.marker');
        fs.writeFileSync(copyFile, macroWithMarker(fs.readFileSync(resolvedMacro, 'utf8'), marker, markerFile), 'utf8');
        macroToRun = copyFile;
      }
      spec = launchSpec(resolvedExecutable, mode, macroToRun);
    } catch (prepError) {
      cleanupTemps();
      return Promise.reject(prepError);
    }

    args = spec.args.slice();
    if (macroArgument !== undefined && macroArgument !== null && String(macroArgument) !== '') {
      args.push(String(macroArgument));
    }

    return new Promise(function (resolve, reject) {
      var stdout = '';
      var stderr = '';
      var sawSuccessMarker = false;
      var settled = false;
      var timer;
      var proc;

      function checkChunkMarker(text) {
        if (sawSuccessMarker) { return; }
        if (options.successMarker) {
          if (text.indexOf(options.successMarker) !== -1) { sawSuccessMarker = true; }
        } else if (/SCI_BITMAP_PONG|SCI_[A-Z0-9_]+_OK/.test(text)) {
          sawSuccessMarker = true;
        }
      }

      try {
        proc = childProcess.spawn(spec.command, args, {
          cwd: options.cwd || path.dirname(resolvedMacro),
          env: options.env || process.env,
          windowsHide: true
        });
      } catch (error) {
        cleanupTemps();
        reject(error);
        return;
      }

      timer = setTimeout(function () {
        if (settled) { return; }
        settled = true;
        try {
          if (typeof process !== 'undefined' && process.platform === 'win32' && proc.pid) {
            childProcess.spawn('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { windowsHide: true });
          } else {
            proc.kill('SIGKILL');
          }
        } catch (ignore) {
          try { proc.kill(); } catch (ignore2) {}
        }
        cleanupTemps();
        reject(new Error('Fiji timed out after ' + timeoutMs + ' ms.'));
      }, timeoutMs);

      proc.stdout.on('data', function (chunk) {
        stdout = (stdout + chunk.toString()).slice(-MAX_OUTPUT);
        checkChunkMarker(stdout);
      });
      proc.stderr.on('data', function (chunk) {
        stderr = (stderr + chunk.toString()).slice(-MAX_OUTPUT);
        checkChunkMarker(stderr);
      });
      proc.on('error', function (error) {
        if (settled) { return; }
        settled = true;
        clearTimeout(timer);
        cleanupTemps();
        reject(error);
      });
      proc.on('close', function (code, signal) {
        var combined;
        var hasSuccess;
        var markerBody = '';
        if (settled) { return; }
        settled = true;
        clearTimeout(timer);
        if (markerFile) {
          try { markerBody = fs.readFileSync(markerFile, 'utf8'); } catch (ignoreRead) { markerBody = ''; }
        }
        cleanupTemps();
        /* The marker file is the Jaunch success signal. Exit code 0 is not:
         * Jaunch still exits 0 when the macro fails, and a Windows Jaunch
         * process does not return console text. Fold a real marker into stdout
         * so callers that look for SCI_BITMAP_PONG / SCI_*_OK keep working.
         * Console text alone is not success — exit() can run after print(). */
        var markerHit = jaunchMacro && !!marker && markerBody.indexOf(marker) !== -1;
        if (markerHit && stdout.indexOf(marker) === -1) {
          stdout += (stdout ? '\n' : '') + marker;
        }
        combined = stdout + '\n' + stderr;
        if (jaunchMacro) {
          if (markerHit) {
            resolve({ code: code, signal: signal, stdout: stdout, stderr: stderr, executable: resolvedExecutable });
          } else {
            reject(new Error('Fiji macro did not finish (no success marker, exit ' + code + '). ' + (stderr || stdout)));
          }
          return;
        }
        /* Fiji often exits non-zero even after a successful macro. Accept known
         * success markers (SCI_BITMAP_*_OK / SCI_BITMAP_PONG) regardless of code. */
        /* 0.8.1: callers may name the exact marker they expect; otherwise accept
         * any SCI_*_OK marker (the old SCI_BITMAP_-only regex rejected
         * SCI_RGB_DECODE_OK whenever Fiji exited non-zero). */
        hasSuccess = sawSuccessMarker || (options.successMarker ?
          combined.indexOf(options.successMarker) !== -1 :
          /SCI_BITMAP_PONG|SCI_[A-Z0-9_]+_OK/.test(combined));
        if (code === 0 || hasSuccess) {
          resolve({ code: code, signal: signal, stdout: stdout, stderr: stderr, executable: resolvedExecutable });
        } else {
          reject(new Error('Fiji exited with code ' + code + '. ' + (stderr || stdout)));
        }
      });
    });
  }

  function testConnection(executable, pingMacroPath) {
    return runMacro(executable, pingMacroPath, 'SCI_BITMAP_TEST', { timeoutMs: 45000, successMarker: 'SCI_BITMAP_PONG' })
      .then(function (result) {
        var combined = result.stdout + '\n' + result.stderr;
        if (combined.indexOf('SCI_BITMAP_PONG') === -1) {
          throw new Error('Fiji launched, but the ping response was not found.');
        }
        return {
          ok: true,
          executable: result.executable,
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
    fijiInstallRoot: fijiInstallRoot,
    findBundledJava: findBundledJava,
    macroWithMarker: macroWithMarker,
    testConnection: testConnection,
    runMacro: runMacro,
    runScript: function(executable,script,options){var opts=Object.assign({},options||{},{script:true});return runMacro(executable,script,null,opts);}
  };
}(this));
