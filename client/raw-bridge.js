/* Reusable Fiji inbox service. No HTTP listener, no shell interpolation. See LICENSE. */
(function (root) {
  'use strict';
  var S = root.SciScientific;
  var JOB_TIMEOUT_MS = 180000;
  var NATIVE_TIFF_MAX = 268435456;

  function create(extensionPath, getFiji, requireFiji) {
    var fs = root.require('fs');
    var path = root.require('path');
    var os = root.require('os');
    var cp = root.require('child_process');
    var service = null;
    var queue = Promise.resolve();

    function missingFiji(message) {
      if (typeof requireFiji === 'function') { requireFiji(); }
      return new Error(message);
    }

    /* Recursive best-effort removal (0.8.1: also removes nested data-* dirs). */
    function cleanup(dir) {
      try {
        fs.readdirSync(dir).forEach(function (n) {
          var p = path.join(dir, n);
          try {
            if (fs.statSync(p).isDirectory()) { cleanup(p); } else { fs.unlinkSync(p); }
          } catch (ignore) {}
        });
        fs.rmdirSync(dir);
      } catch (ignore) {}
    }

    function killProcTree(proc, force) {
      if (!proc) { return; }
      try {
        if (typeof process !== 'undefined' && process.platform === 'win32' && proc.pid) {
          cp.spawn('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { windowsHide: true });
          return;
        }
      } catch (ignoreWin) {}
      try { proc.kill(force ? 'SIGKILL' : 'SIGTERM'); } catch (ignoreKill) {}
    }

    function sameDirPath(a, b) {
      var ra = path.resolve(String(a || ''));
      var rb = path.resolve(String(b || ''));
      try { ra = fs.realpathSync(ra); } catch (ignoreA) {}
      try { rb = fs.realpathSync(rb); } catch (ignoreB) {}
      if (typeof process !== 'undefined' && (process.platform === 'win32' || process.platform === 'darwin')) {
        return ra.toLowerCase() === rb.toLowerCase();
      }
      return ra === rb;
    }

    function start() {
      if (service && !service.dead) { return service; }
      if (service && service.dir) { cleanup(service.dir); }
      /* The script path goes to Fiji on the command line. Keep it ASCII (see
       * SciBitmapFiji.asciiWorkRoot): Java 8 garbles a Chinese temp path there. */
      var workRoot = (root.SciBitmapFiji && root.SciBitmapFiji.asciiWorkRoot) ? root.SciBitmapFiji.asciiWorkRoot() : os.tmpdir();
      var dir = fs.mkdtempSync(path.join(workRoot, 'paperfig-engine-'));
      try {
        var script = path.join(dir, 'engine.groovy');
        var code = fs.readFileSync(path.join(extensionPath, 'scripts/raw-service.groovy'), 'utf8');
        var marker = 'def processRequest =';
        if (code.indexOf(marker) === -1) { throw new Error('raw-service.groovy: injection marker missing'); }
        /* 0.8.1: pass the inbox via the PAPERFIG_INBOX environment variable
         * instead of splicing a path literal into Groovy source (a GString
         * would interpolate "$" in the temp path). */
        fs.writeFileSync(script, code, 'utf8');
        var exe = root.SciBitmapFiji.resolveExecutable(getFiji());
        /* 1.3.1: Jaunch --run does not execute Groovy. launchSpec starts bundled
         * Java with ClassLauncher. Legacy ImageJ-* keep --ij2 --headless --console --run. */
        var spec;
        if (root.SciBitmapFiji.launchSpec) {
          spec = root.SciBitmapFiji.launchSpec(exe, 'script', script);
        } else {
          var legacyArgs = root.SciBitmapFiji.launcherArgs ? root.SciBitmapFiji.launcherArgs(exe, 'script', script) : ['--ij2', '--headless', '--console', '--run', script];
          spec = { command: exe, args: legacyArgs };
        }
        var proc = cp.spawn(spec.command, spec.args,
          { windowsHide: true, cwd: dir, env: Object.assign({}, (typeof process !== 'undefined' && process.env) || {}, spec.env || {}, { PAPERFIG_INBOX: dir }) });
        service = { dir: dir, proc: proc, dead: false, log: '', command: spec.command, exe: exe };
        var own = service;
        function log(b) { own.log = (own.log + b.toString()).slice(-12000); }
        proc.stdout.on('data', log);
        proc.stderr.on('data', log);
        proc.on('error', function (e) { own.dead = true; log(e.message); });
        proc.on('close', function () { own.dead = true; });
        return service;
      } catch (startErr) {
        cleanup(dir);
        throw startErr;
      }
    }

    function stopping(own) {
      return own.dead || fs.existsSync(path.join(own.dir, 'stopping'));
    }

    function decodePlaneAsync(file, d) {
      return new Promise(function (resolve, reject) {
        fs.readFile(file, function (err, bytes) {
          if (err) { reject(err); return; }
          try {
            var n = d.width * d.height;
            if (bytes.length !== n * d.bits / 8) { throw new Error('Raw plane length mismatch'); }
            if (d.bits === 16) {
              /* Engine guarantees little-endian; copy into an aligned buffer. */
              var ab = new ArrayBuffer(bytes.length);
              new Uint8Array(ab).set(bytes);
              resolve(new Uint16Array(ab));
            } else {
              resolve(new Uint8Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)));
            }
          } catch (decodeErr) {
            reject(decodeErr);
          }
        });
      });
    }

    function submitOnce(req) {
      var own = start();
      if (stopping(own)) { return Promise.reject({ retry: true }); }
      var id = 'job-' + Date.now() + '-' + Math.random().toString(36).slice(2);
      var jobDir = fs.mkdtempSync(path.join(own.dir, 'data-'));
      var requestPath = path.join(own.dir, id + '.request.json');
      var responsePath = path.join(own.dir, id + '.response.json');
      var job = Object.assign({}, req, { output: path.join(jobDir, 'metadata.json') });
      try {
        fs.writeFileSync(requestPath + '.partial', JSON.stringify(job), 'utf8');
        fs.renameSync(requestPath + '.partial', requestPath);
      } catch (prepErr) {
        try { fs.unlinkSync(requestPath + '.partial'); } catch (ignoreP) {}
        cleanup(jobDir);
        return Promise.reject(prepErr);
      }

      return new Promise(function (resolve, reject) {
        var began = Date.now();
        function finish(error, d) {
          cleanup(jobDir);
          try { fs.unlinkSync(responsePath); } catch (ignore) {}
          if (error) { reject(error); } else { resolve(d); }
        }
        function poll() {
          try {
            if (fs.existsSync(responsePath)) {
              var status = JSON.parse(fs.readFileSync(responsePath, 'utf8'));
              if (!status.ok) { throw new Error(status.error || 'Raw engine failed'); }
              var d = JSON.parse(fs.readFileSync(job.output, 'utf8'));
              if (!d.ok) { throw new Error(d.error); }
              if (!Array.isArray(d.files) || d.files.length > 8) { throw new Error('Invalid raw engine response'); }
              if (!(d.width > 0 && d.height > 0 && (d.bits === 8 || d.bits === 16))) { throw new Error('Invalid raw engine geometry'); }
              for (var fi = 0; fi < d.files.length; fi += 1) {
                if (!sameDirPath(path.dirname(path.resolve(d.files[fi])), jobDir)) { throw new Error('Unexpected plane path'); }
              }
              return Promise.all(d.files.map(function (f) { return decodePlaneAsync(f, d); }))
                .then(function (planes) {
                  d.planes = planes;
                  delete d.files;
                  finish(null, S.prepare(d));
                })
                .catch(function (decodeErr) { finish(decodeErr); });
            }
            /* 1.3.3: a Java too old for this Fiji gets the same clear error as macros,
             * not a retry. */
            var javaErr = own.dead && root.SciBitmapFiji && root.SciBitmapFiji.javaVersionError ?
              root.SciBitmapFiji.javaVersionError(own.log, own.command, own.exe) : null;
            if (javaErr) {
              try { fs.unlinkSync(requestPath); } catch (ignoreJ) {}
              throw javaErr;
            }
            /* Request never consumed and service went away (idle exit race): retry on a fresh service. */
            if (stopping(own) && fs.existsSync(requestPath)) {
              try { fs.unlinkSync(requestPath); } catch (ignore) {}
              return finish({ retry: true });
            }
            if (own.dead) {
              throw new Error('Fiji service exited: ' + (root.SciBitmapFiji && root.SciBitmapFiji.outputText ? root.SciBitmapFiji.outputText(own.log, '') : own.log));
            }
            if (Date.now() - began > JOB_TIMEOUT_MS) {
              try { fs.unlinkSync(requestPath); } catch (ignoreReq) {}
              own.dead = true;
              killProcTree(own.proc, true);
              throw new Error('Fiji service timed out after ' + (JOB_TIMEOUT_MS / 1000) + ' seconds');
            }
            setTimeout(poll, 150);
          } catch (e) { finish(e); }
        }
        poll();
      });
    }

    function submit(req) {
      return submitOnce(req).catch(function (e) {
        if (e && e.retry) {
          /* Same as timeout and stop(): end the whole tree, or the legacy launcher's child Java stays. */
          if (service && !service.dead) { service.dead = true; killProcTree(service.proc, true); }
          return submitOnce(req).catch(function (e2) {
            throw (e2 && e2.retry) ? new Error('Fiji service restarted during request; try again.') : e2;
          });
        }
        throw e;
      });
    }

    function readNative(source, req) {
      /* Async read keeps the CEP panel responsive for large TIFFs. */
      return new Promise(function (resolve, reject) {
        fs.readFile(source, function (err, buf) { if (err) { reject(err); } else { resolve(buf); } });
      }).then(function (buf) { return S.nativeTiff(buf, req); });
    }

    function load(source, plane) {
      plane = plane || {};
      var req = { source: source, series: Number(plane.series || 0), z: Number(plane.z || 0), t: Number(plane.t || 0) };
      var task = function () {
        return Promise.resolve().then(function () {
          var st = fs.statSync(source);
          if (st.size <= NATIVE_TIFF_MAX && /\.tiff?$/i.test(source)) {
            return readNative(source, req).catch(function (nativeError) {
              if (!getFiji()) { throw missingFiji(nativeError.message + ' · Configure Fiji + Bio-Formats for this layout.'); }
              return submit(req);
            });
          }
          if (!getFiji()) { throw missingFiji('Configure Fiji for raw data'); }
          return submit(req);
        });
      };
      var result = queue.then(task, task);
      queue = result.catch(function () {});
      return result;
    }

    function stop(immediate) {
      if (!service) { return; }
      var own = service;
      if (!own.dead) {
        try { fs.writeFileSync(path.join(own.dir, 'shutdown'), '1'); } catch (ignore) {}
      }
      own.dead = true;
      if (immediate) {
        killProcTree(own.proc, true);
        cleanup(own.dir);
        return;
      }
      setTimeout(function () {
        killProcTree(own.proc, true);
        setTimeout(function () { cleanup(own.dir); }, 500);
      }, 2000);
    }

    return {
      load: load,
      stop: stop,
      status: function () { return service ? (service.dead ? 'stopped' : 'running') : 'not started'; }
    };
  }

  root.SciRawBridge = { create: create };
}(window));
