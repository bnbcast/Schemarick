/* Schemarick Sketch interpreter: sandboxed Arduino-subset running inside the Studio tick.
   Generator-based: delay(ms) yields, the Studio advances virtual time per 100 ms tick.
   UMD (window.SchemarickSketch / module.exports) so Node tests can drive it with a mock API. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SchemarickSketch = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var TYPE_WORDS = { int: 1, float: 1, long: 1, short: 1, unsigned: 1, signed: 1, void: 1, bool: 1, boolean: 1, char: 1, byte: 1, const: 1, static: 1, volatile: 1, uint8_t: 1, uint16_t: 1, uint32_t: 1, int16_t: 1, int32_t: 1, size_t: 1, double: 1, String: 1 };
  function sketchError(line, msg) { var e = new Error(msg); e.line = line; e.sketch = true; return e; }

  /* ---------------- Tokenizer ---------------- */
  function tokenize(src) {
    var tokens = [], macros = {}, i = 0, line = 1;
    var lines = src.split('\n');
    // preprocessor: collect #define, drop other # lines
    var cleaned = [];
    lines.forEach(function (l) {
      var m = l.match(/^\s*#\s*define\s+([A-Za-z_][A-Za-z0-9_]*)\s+(.+?)\s*$/);
      if (m) { macros[m[1]] = m[2]; cleaned.push(''); }
      else if (/^\s*#/.test(l)) cleaned.push('');
      else cleaned.push(l);
    });
    src = cleaned.join('\n');
    function isDigit(c) { return c >= '0' && c <= '9'; }
    function isIdStart(c) { return /[A-Za-z_]/.test(c); }
    function isIdChar(c) { return /[A-Za-z0-9_]/.test(c); }
    while (i < src.length) {
      var c = src[i];
      if (c === '\n') { line++; i++; continue; }
      if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
      if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (c === '/' && src[i + 1] === '*') { i += 2; while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') line++; i++; } i += 2; continue; }
      if (c === '"') {
        var j = i + 1, s = '';
        while (j < src.length && src[j] !== '"') { if (src[j] === '\\') { s += src[j + 1] === 'n' ? '\n' : src[j + 1]; j += 2; } else { s += src[j]; j++; } }
        if (j >= src.length) throw sketchError(line, 'Unterminated string');
        tokens.push({ t: 'str', v: s, line: line }); i = j + 1; continue;
      }
      if (c === "'") {
        var j2 = i + 1, s2 = '';
        while (j2 < src.length && src[j2] !== "'") { s2 += src[j2]; j2++; }
        tokens.push({ t: 'num', v: s2.charCodeAt(0) || 0, char: true, line: line }); i = j2 + 1; continue;
      }
      if (isDigit(c) || (c === '.' && isDigit(src[i + 1]))) {
        var num = '', isFloat = false;
        while (i < src.length && (isDigit(src[i]) || src[i] === '.')) { if (src[i] === '.') isFloat = true; num += src[i]; i++; }
        if (src[i] === 'e' || src[i] === 'E') { isFloat = true; num += src[i]; i++; if (src[i] === '+' || src[i] === '-') { num += src[i]; i++; } while (i < src.length && isDigit(src[i])) { num += src[i]; i++; } }
        tokens.push({ t: 'num', v: parseFloat(num), line: line }); continue;
      }
      if (isIdStart(c)) {
        var id = '';
        while (i < src.length && isIdChar(src[i])) { id += src[i]; i++; }
        if (macros[id] != null) {
          // inline macro tokens by re-tokenizing its value (numbers/idents only, shallow)
          var mv = macros[id];
          while (mv.length > 1 && mv[0] === '(' && mv[mv.length - 1] === ')') {
            var depth0 = 0, outer0 = true;
            for (var ci0 = 0; ci0 < mv.length; ci0++) { if (mv[ci0] === '(') depth0++; else if (mv[ci0] === ')') { depth0--; if (depth0 === 0 && ci0 < mv.length - 1) { outer0 = false; break; } } }
            if (!outer0 || depth0 !== 0) break;
            mv = mv.slice(1, -1).trim();
          }
          if (/^-?\d+(\.\d+)?$/.test(mv)) tokens.push({ t: 'num', v: parseFloat(mv), line: line });
          else if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(mv)) tokens.push({ t: 'id', v: mv, line: line });
          else tokens.push({ t: 'id', v: id, line: line });
        } else tokens.push({ t: 'id', v: id, line: line });
        continue;
      }
      var two = src.substr(i, 2);
      if (['==', '!=', '<=', '>=', '&&', '||', '++', '--'].indexOf(two) !== -1) { tokens.push({ t: 'op', v: two, line: line }); i += 2; continue; }
      if ('+-*/%<>=!(){}[],;.:?'.indexOf(c) !== -1) { tokens.push({ t: 'op', v: c, line: line }); i++; continue; }
      throw sketchError(line, 'Unexpected character "' + c + '"');
    }
    tokens.push({ t: 'eof', v: '', line: line });
    return tokens;
  }

  /* ---------------- Parser ---------------- */
  function parse(src) {
    var tokens = tokenize(src), pos = 0;
    function peek(k) { return tokens[Math.min(pos + (k || 0), tokens.length - 1)]; }
    function next() { return tokens[pos++]; }
    function expect(v) { var tk = next(); if (tk.v !== v) throw sketchError(tk.line, 'Expected "' + v + '" but found "' + (tk.v || 'end') + '"'); return tk; }
    function match(v) { if (peek().v === v) { pos++; return true; } return false; }
    function isTypeAt(p) { var tk = tokens[p]; return tk && tk.t === 'id' && TYPE_WORDS[tk.v]; }
    function skipTypes() { while (isTypeAt(pos)) pos++; }
    function captureType() {
      var words = [], p = pos;
      while (isTypeAt(p)) { words.push(tokens[p].v); p++; }
      if (!words.length) return null;
      if (words.indexOf('float') !== -1 || words.indexOf('double') !== -1) return 'float';
      if (words.indexOf('String') !== -1) return 'string';
      if (words.indexOf('char') !== -1) return 'char';
      if (words.indexOf('bool') !== -1 || words.indexOf('boolean') !== -1) return 'bool';
      return 'int';
    }

    function parseProgram() {
      var body = [];
      while (peek().t !== 'eof') body.push(parseStmt(true));
      return { kind: 'program', body: body };
    }
    function parseBlock() {
      var open = expect('{'), body = [];
      while (peek().v !== '}' && peek().t !== 'eof') body.push(parseStmt(false));
      expect('}');
      return { kind: 'block', body: body, line: open.line };
    }
    function parseStmt(topLevel) {
      var tk = peek();
      if (tk.v === '{') return parseBlock();
      if (tk.t === 'id' && tk.v === 'if') { next(); expect('('); var cond = parseExpr(); expect(')'); var thenS = parseStmt(false); var elseS = null; if (peek().v === 'else') { next(); elseS = parseStmt(false); } return { kind: 'if', cond: cond, thenS: thenS, elseS: elseS, line: tk.line }; }
      if (tk.t === 'id' && tk.v === 'for') {
        next(); expect('(');
        var init = null;
        if (peek().v !== ';') init = isTypeAt(pos) ? parseDecl(false) : { kind: 'exprStmt', expr: parseExpr(), line: tk.line };
        else next();
        if (!init || init.kind === 'exprStmt') expect(';');
        var cond2 = peek().v === ';' ? null : parseExpr(); expect(';');
        var stepE = peek().v === ')' ? null : parseExpr(); expect(')');
        return { kind: 'for', init: init, cond: cond2, step: stepE, body: parseStmt(false), line: tk.line };
      }
      if (tk.t === 'id' && tk.v === 'while') { next(); expect('('); var wc = parseExpr(); expect(')'); return { kind: 'while', cond: wc, body: parseStmt(false), line: tk.line }; }
      if (tk.t === 'id' && (tk.v === 'break' || tk.v === 'continue')) { next(); expect(';'); return { kind: tk.v, line: tk.line }; }
      if (tk.t === 'id' && tk.v === 'switch') {
        next(); expect('('); var swE = parseExpr(); expect(')'); expect('{');
        var swCases = [], swCur = null;
        while (peek().v !== '}' && peek().t !== 'eof') {
          if (peek().v === 'case') { next(); var swTest = parseExpr(); expect(':'); swCur = { test: swTest, body: [] }; swCases.push(swCur); }
          else if (peek().v === 'default') { next(); expect(':'); swCur = { test: null, body: [] }; swCases.push(swCur); }
          else { if (!swCur) throw sketchError(peek().line, 'Statement before first case in switch'); swCur.body.push(parseStmt(false)); }
        }
        expect('}');
        return { kind: 'switch', expr: swE, cases: swCases, line: tk.line };
      }
      if (tk.t === 'id' && tk.v === 'return') { next(); var rv = peek().v === ';' ? null : parseExpr(); expect(';'); return { kind: 'return', expr: rv, line: tk.line }; }
      // function definition: [types] id '(' ...
      var save = pos;
      skipTypes();
      var hadType = pos > save;
      if (peek().t === 'id' && peek(1).v === '(') {
        // lookahead: closing paren followed by '{' => function; ';' with a leading type => prototype
        var scan = pos + 1, depth = 0, isFn = false, isProto = false;
        while (scan < tokens.length) { if (tokens[scan].v === '(') depth++; else if (tokens[scan].v === ')') { depth--; if (!depth) { isFn = tokens[scan + 1] && tokens[scan + 1].v === '{'; isProto = hadType && tokens[scan + 1] && tokens[scan + 1].v === ';'; break; } } scan++; }
        if (isProto && !isFn) { var protoName = peek().v; pos = scan + 1; expect(';'); return { kind: 'proto', name: protoName, line: tk.line }; }
        if (isFn && topLevel) {
          var fname = next().v; expect('('); var params = [], paramTypes = [];
          if (peek().v !== ')') {
            while (true) { var pt2 = captureType(); skipTypes(); var pn = next(); if (pn.t !== 'id') throw sketchError(pn.line, 'Expected parameter name'); params.push(pn.v); paramTypes.push(pt2); if (tokens[pos] && tokens[pos].v === '[') { pos++; expect(']'); } if (!match(',')) break; }
          }
          expect(')');
          return { kind: 'func', name: fname, params: params, paramTypes: paramTypes, body: parseBlock(), line: tk.line };
        }
      }
      pos = save;
      if (isTypeAt(pos)) return parseDecl(false);
      if (tk.v === ';') { next(); return { kind: 'empty', line: tk.line }; }
      var expr = parseExpr();
      expect(';');
      return { kind: 'exprStmt', expr: expr, line: tk.line };
    }
    function parseDecl(inFor) {
      var declType = captureType();
      skipTypes();
      var decls = [], startLine = peek().line;
      while (true) {
        var idTk = next();
        if (idTk.t !== 'id') throw sketchError(idTk.line, 'Expected variable name, found "' + idTk.v + '"');
        var isArr = false, arrInit = null, initE = null, arrSize = null;
        if (match('[')) { isArr = true; if (peek().v !== ']') arrSize = parseExpr(); expect(']'); }
        if (match('=')) {
          if (peek().v === '{') { next(); arrInit = []; if (peek().v !== '}') { while (true) { arrInit.push(parseExpr()); if (!match(',')) break; } } expect('}'); }
          else initE = parseExpr();
        }
        decls.push({ name: idTk.v, isArr: isArr, arrInit: arrInit, arrSize: arrSize, init: initE, line: idTk.line });
        if (!match(',')) break;
      }
      if (!inFor) expect(';');
      return { kind: 'decl', decls: decls, type: declType, line: startLine };
    }
    function parseExpr() { return parseAssign(); }
    function parseAssign() {
      var left = parseTernary();
      if (peek().v === '=' && left.kind === 'id') { next(); var right = parseAssign(); return { kind: 'assign', name: left.name, value: right, line: left.line }; }
      if (peek().v === '=' && left.kind === 'index') { next(); var rv = parseAssign(); return { kind: 'assignIndex', obj: left.obj, index: left.index, value: rv, line: left.line }; }
      return left;
    }
    function parseTernary() {
      var c = parseOr();
      if (match('?')) { var a = parseAssign(); expect(':'); var b = parseAssign(); return { kind: 'ternary', cond: c, a: a, b: b, line: c.line }; }
      return c;
    }
    function parseOr() { var l = parseAnd(); while (peek().v === '||') { var op = next(); l = { kind: 'bin', op: '||', l: l, r: parseAnd(), line: op.line }; } return l; }
    function parseAnd() { var l = parseEq(); while (peek().v === '&&') { var op = next(); l = { kind: 'bin', op: '&&', l: l, r: parseEq(), line: op.line }; } return l; }
    function parseEq() { var l = parseRel(); while (['==', '!='].indexOf(peek().v) !== -1) { var op = next(); l = { kind: 'bin', op: op.v, l: l, r: parseRel(), line: op.line }; } return l; }
    function parseRel() { var l = parseAdd(); while (['<', '>', '<=', '>='].indexOf(peek().v) !== -1) { var op = next(); l = { kind: 'bin', op: op.v, l: l, r: parseAdd(), line: op.line }; } return l; }
    function parseAdd() { var l = parseMul(); while (peek().v === '+' || peek().v === '-') { var op = next(); l = { kind: 'bin', op: op.v, l: l, r: parseMul(), line: op.line }; } return l; }
    function parseMul() { var l = parseUnary(); while (['*', '/', '%'].indexOf(peek().v) !== -1) { var op = next(); l = { kind: 'bin', op: op.v, l: l, r: parseUnary(), line: op.line }; } return l; }
    function parseUnary() {
      var tk = peek();
      if (tk.v === '-' || tk.v === '!') { next(); return { kind: 'unary', op: tk.v, e: parseUnary(), line: tk.line }; }
      if (tk.v === '++' || tk.v === '--') { next(); var tgt = parseUnary(); return { kind: 'preinc', op: tk.v, target: tgt, line: tk.line }; }
      return parsePostfix();
    }
    function parsePostfix() {
      var e = parsePrimary();
      while (true) {
        if (peek().v === '(') {
          next(); var args = [];
          if (peek().v !== ')') { while (true) { args.push(parseExpr()); if (!match(',')) break; } }
          expect(')');
          e = { kind: 'call', callee: e, args: args, line: e.line };
        } else if (peek().v === '.' ) {
          next(); var mem = next(); if (mem.t !== 'id') throw sketchError(mem.line, 'Expected member name after "."');
          e = { kind: 'member', obj: e, name: mem.v, line: e.line };
        } else if (peek().v === '[') {
          next(); var idx = parseExpr(); expect(']');
          e = { kind: 'index', obj: e, index: idx, line: e.line };
        } else if (peek().v === '++' || peek().v === '--') {
          var op2 = next(); e = { kind: 'postinc', op: op2.v, target: e, line: op2.line };
        } else break;
      }
      return e;
    }
    function parsePrimary() {
      var tk = next();
      if (tk.t === 'num') return { kind: 'num', v: tk.v, char: !!tk.char, line: tk.line };
      if (tk.t === 'str') return { kind: 'str', v: tk.v, line: tk.line };
      if (tk.t === 'id') return { kind: 'id', name: tk.v, line: tk.line };
      if (tk.v === '(') { var e = parseExpr(); expect(')'); return e; }
      throw sketchError(tk.line, 'Unexpected token "' + (tk.v || 'end of file') + '"');
    }
    return parseProgram();
  }

  /* ---------------- Runtime ---------------- */
  function Env(parent) { this.vars = new Map(); this.types = new Map(); this.parent = parent || null; }
  Env.prototype.get = function (name) { var e = this; while (e) { if (e.vars.has(name)) return e.vars.get(name); e = e.parent; } return undefined; };
  Env.prototype.declare = function (name, v, type) { this.vars.set(name, v); if (type) this.types.set(name, type); };
  Env.prototype.typeOf = function (name) { var e = this; while (e) { if (e.types.has(name)) return e.types.get(name); e = e.parent; } return null; };
  Env.prototype.assign = function (name, v, line) { var e = this; while (e) { if (e.vars.has(name)) { e.vars.set(name, coerceVal(v, e.types.get(name))); return; } e = e.parent; } throw sketchError(line || 0, 'Assignment to undeclared variable "' + name + '" (declare it first, e.g. int ' + name + ' = 0;)'); };
  Env.prototype.has = function (name) { var e = this; while (e) { if (e.vars.has(name)) return true; e = e.parent; } return false; };

  function coerceVal(v, type) {
    if (!type || v === undefined || v === null) return v;
    if (type === 'int' || type === 'char') return typeof v === 'number' ? Math.trunc(v) : v;
    if (type === 'float') return typeof v === 'number' ? v : v;
    if (type === 'bool') return v ? 1 : 0;
    if (type === 'string') return typeof v === 'string' ? v : String(v);
    return v;
  }

  function fmtVal(v, opts) {
    if (v === undefined || v === null) return '';
    if (typeof opts === 'number') opts = { base: opts };
    if (typeof v === 'number' && opts && opts.char) return String.fromCharCode(v & 0xff);
    if (typeof v === 'string') return v;
    if (typeof v === 'boolean') return v ? '1' : '0';
    if (typeof v === 'number') {
      if (isNaN(v)) return 'nan';
      if (!isFinite(v)) return v > 0 ? 'inf' : '-inf';
      var base = opts && opts.base;
      if (base && base !== 10 && (base === 2 || base === 8 || base === 16)) {
        var iv = Math.trunc(v);
        return iv < 0 ? (iv >>> 0).toString(base) : iv.toString(base);
      }
      if (Math.abs(v - Math.round(v)) < 1e-9) return String(Math.round(v));
      return v.toFixed(2);
    }
    return String(v);
  }

  function createRunner(source, api) {
    var prog = null, funcs = {}, globals = null, loopGen = null;
    var steps = 0, STEP_CAP = 50000;
    var delayLeft = 0;
    var rngState = 1, callDepth = 0;
    function rng() { // mulberry32 — deterministic per runner (BG P0-3)
      rngState = (rngState + 0x6D2B79F5) >>> 0;
      var t = rngState;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    function bump(line) { if (++steps > STEP_CAP) throw sketchError(line || 0, 'Step budget exceeded — likely an infinite loop without delay()'); }

    /* execStmt is a generator: yields {delay:ms} */
    function* execStmt(stmt, env) {
      bump(stmt && stmt.line);
      switch (stmt.kind) {
        case 'empty': return null;
        case 'block': {
          varbenv(env);
          var child = new Env(env);
          for (var i = 0; i < stmt.body.length; i++) { var r = yield* execStmt(stmt.body[i], child); if (r && (r.__return || r.__break || r.__continue)) return r; }
          return null;
        }
        case 'decl': {
          stmt.decls.forEach(function (d) {
            var v;
            if (d.arrInit) v = d.arrInit.map(function (e) { return evalExpr(e, env); });
            else if (d.isArr) {
              var nArr = d.arrSize ? Math.floor(+evalExpr(d.arrSize, env)) : 0;
              if (!(nArr >= 0) || nArr > 100000) throw sketchError(d.line, 'Invalid array size');
              v = new Array(nArr).fill(0);
            }
            else if (d.init) v = evalExpr(d.init, env);
            else v = 0;
            v = d.isArr ? v : coerceVal(v, stmt.type);
            env.declare(d.name, v, stmt.type);
          });
          return null;
        }
        case 'func': return null; // collected at compile
        case 'exprStmt': {
          var ex = stmt.expr;
          if (ex.kind === 'call' && ex.callee.kind === 'id' && ex.callee.name === 'delay') {
            var ms = Math.max(0, +evalExpr(ex.args[0], env) || 0);
            yield { delay: ms };
            return null;
          }
          if (ex.kind === 'call' && ex.callee.kind === 'id' && funcs[ex.callee.name]) {
            var fargs = ex.args.map(function (a) { return evalExpr(a, env); });
            var rr2 = yield* invokeGen(ex.callee.name, fargs, ex.line);
            return rr2;
          }
          evalExpr(ex, env);
          return null;
        }
        case 'if': {
          if (truthy(evalExpr(stmt.cond, env))) return yield* execStmt(stmt.thenS, env);
          if (stmt.elseS) return yield* execStmt(stmt.elseS, env);
          return null;
        }
        case 'while': {
          while (truthy(evalExpr(stmt.cond, env))) { bump(stmt.line); var rw = yield* execStmt(stmt.body, env); if (rw && rw.__return) return rw; if (rw && rw.__break) return null; }
          return null;
        }
        case 'continue': return { __continue: true };
        case 'break': return { __break: true };
        case 'proto': return null;
        case 'switch': {
          var disc = evalExpr(stmt.expr, env);
          var startIdx = -1;
          for (var ci3 = 0; ci3 < stmt.cases.length; ci3++) { var cs3 = stmt.cases[ci3]; if (cs3.test != null && evalExpr(cs3.test, env) == disc) { startIdx = ci3; break; } } // eslint-disable-line eqeqeq
          if (startIdx < 0) { for (var cj3 = 0; cj3 < stmt.cases.length; cj3++) if (stmt.cases[cj3].test == null) { startIdx = cj3; break; } }
          if (startIdx < 0) return null;
          for (var ck3 = startIdx; ck3 < stmt.cases.length; ck3++) {
            var cbody = stmt.cases[ck3].body;
            for (var cl3 = 0; cl3 < cbody.length; cl3++) {
              var rs3 = yield* execStmt(cbody[cl3], env);
              if (rs3 && rs3.__break) return null;
              if (rs3 && (rs3.__return || rs3.__continue)) return rs3;
            }
          }
          return null;
        }
        case 'for': {
          var fenv = new Env(env);
          if (stmt.init) { if (stmt.init.kind === 'decl') yield* execStmt(stmt.init, fenv); else if (stmt.init.kind === 'exprStmt') evalExpr(stmt.init.expr, fenv); }
          while (!stmt.cond || truthy(evalExpr(stmt.cond, fenv))) {
            bump(stmt.line);
            var rf = yield* execStmt(stmt.body, fenv);
            if (rf && rf.__return) return rf;
            if (rf && rf.__break) return null;
            if (stmt.step) evalExpr(stmt.step, fenv); // __continue still runs the step (C++ semantics)
          }
          return null;
        }
        case 'return': return { __return: true, value: stmt.expr ? evalExpr(stmt.expr, env) : undefined };
      }
      return null;
    }
    function varbenv() {}
    function truthy(v) { return !!v && v !== 0; }

    function runSync(genFn) {
      var g = genFn, r = g.next();
      var guard = 0;
      while (!r.done) { if (++guard > 100000) throw sketchError(0, 'Step budget exceeded in setup/helpers'); r = g.next(); }
      return r.value;
    }

    function* invokeGen(name, args, callLine) {
      var fn = funcs[name];
      if (!fn) throw sketchError(callLine || 0, 'Unknown function "' + name + '"');
      if (callDepth >= 64) throw sketchError(callLine || 0, 'Call depth exceeded (64) — recursive function?');
      callDepth++;
      try {
        var local = new Env(globals);
        fn.params.forEach(function (p, i) { local.declare(p, coerceVal(args[i], fn.paramTypes && fn.paramTypes[i]), fn.paramTypes && fn.paramTypes[i]); });
        var r = yield* execStmt(fn.body, local);
        if (r && (r.__break || r.__continue)) throw sketchError(callLine || 0, (r.__break ? 'break' : 'continue') + ' outside a loop or switch');
        return r && r.__return ? r.value : undefined;
      } finally { callDepth--; }
    }
    function callUserFunction(name, args, callLine) {
      return runSync(invokeGen(name, args, callLine));
    }
    function* execBlockAsGen(block, env) { return yield* execStmt(block, env); }

    function evalExpr(node, env) {
      bump(node.line);
      switch (node.kind) {
        case 'num': return node.v;
        case 'str': return node.v;
        case 'id': {
          if (env.has(node.name)) return env.get(node.name);
          if (CONSTANTS.hasOwnProperty(node.name)) return CONSTANTS[node.name];
          throw sketchError(node.line, 'Unknown variable "' + node.name + '"');
        }
        case 'member': {
          if (node.obj.kind === 'id' && node.obj.name === 'Serial') return { __serialMember: node.name };
          var ov = evalExpr(node.obj, env);
          if (ov && typeof ov === 'object' && node.name in ov) return ov[node.name];
          throw sketchError(node.line, 'Unknown member "' + node.name + '"');
        }
        case 'index': {
          var arr = evalExpr(node.obj, env); var ix = Math.floor(+evalExpr(node.index, env));
          if (Array.isArray(arr)) { if (!(ix >= 0) || ix >= arr.length) throw sketchError(node.line, 'Array index out of bounds'); return arr[ix]; }
          if (typeof arr === 'string') return arr.charCodeAt(ix) || 0;
          throw sketchError(node.line, 'Indexing a non-array value');
        }
        case 'assign': { var v = evalExpr(node.value, env); env.assign(node.name, v, node.line); return v; }
        case 'assignIndex': {
          var a2 = evalExpr(node.obj, env); var ix2 = Math.floor(+evalExpr(node.index, env)); var v2 = evalExpr(node.value, env);
          if (Array.isArray(a2)) { if (!(ix2 >= 0) || ix2 >= a2.length) throw sketchError(node.line, 'Array index out of bounds'); a2[ix2] = v2; return v2; }
          throw sketchError(node.line, 'Index assignment on non-array');
        }
        case 'preinc': case 'postinc': {
          var cur = evalExpr(node.target, env); var nv = cur + (node.op === '++' ? 1 : -1);
          assignTarget(node.target, nv, env);
          return node.kind === 'preinc' ? nv : cur;
        }
        case 'unary': { var u = evalExpr(node.e, env); return node.op === '-' ? -u : (truthy(u) ? 0 : 1); }
        case 'ternary': return truthy(evalExpr(node.cond, env)) ? evalExpr(node.a, env) : evalExpr(node.b, env);
        case 'bin': {
          if (node.op === '&&') { var l0 = evalExpr(node.l, env); return truthy(l0) ? (truthy(evalExpr(node.r, env)) ? 1 : 0) : 0; }
          if (node.op === '||') { var l1 = evalExpr(node.l, env); return truthy(l1) ? 1 : (truthy(evalExpr(node.r, env)) ? 1 : 0); }
          var lv = evalExpr(node.l, env), rv = evalExpr(node.r, env);
          switch (node.op) {
            case '+': return (typeof lv === 'string' || typeof rv === 'string') ? String(lv) + String(rv) : lv + rv;
            case '-': return lv - rv;
            case '*': return lv * rv;
            case '/': if (rv === 0) throw sketchError(node.line, 'Division by zero'); return (Number.isInteger(lv) && Number.isInteger(rv)) ? Math.trunc(lv / rv) : lv / rv;
            case '%': if (rv === 0) throw sketchError(node.line, 'Division by zero'); return lv % rv;
            case '==': return lv == rv ? 1 : 0;
            case '!=': return lv != rv ? 1 : 0;
            case '<': return lv < rv ? 1 : 0;
            case '>': return lv > rv ? 1 : 0;
            case '<=': return lv <= rv ? 1 : 0;
            case '>=': return lv >= rv ? 1 : 0;
          }
          return 0;
        }
        case 'call': return evalCall(node, env);
      }
      throw sketchError(node.line || 0, 'Unsupported expression');
    }
    function assignTarget(target, v, env) {
      if (target.kind === 'id') env.assign(target.name, v, target.line);
      else if (target.kind === 'index') { var a = evalExpr(target.obj, env); var ai = Math.floor(+evalExpr(target.index, env)); if (Array.isArray(a) && (!(ai >= 0) || ai >= a.length)) throw sketchError(target.line || 0, 'Array index out of bounds'); a[ai] = v; }
      else throw sketchError(target.line || 0, 'Invalid assignment target');
    }
    function evalCall(node, env) {
      var callee = node.callee;
      // Serial.print / println / begin
      if (callee.kind === 'member' && callee.obj.kind === 'id' && callee.obj.name === 'Serial') {
        if (['begin', 'print', 'println'].indexOf(callee.name) === -1) throw sketchError(node.line, 'Serial.' + callee.name + ' is not supported in the simulator (use print/println/begin)');
        var sargs = node.args.map(function (a) { return evalExpr(a, env); });
        if (callee.name === 'begin') { api.log('[Serial ' + fmtVal(sargs[0]) + ' baud]'); return 0; }
        var arg0 = node.args[0];
        var char0 = !!(arg0 && ((arg0.kind === 'num' && arg0.char) || (arg0.kind === 'id' && env.typeOf && env.typeOf(arg0.name) === 'char')));
        var baseArg = sargs.length >= 2 ? sargs[1] : null;
        var txt;
        if (baseArg != null && (baseArg === 2 || baseArg === 8 || baseArg === 10 || baseArg === 16)) txt = fmtVal(sargs[0], { base: baseArg, char: char0 });
        else txt = sargs.map(function (a, i2) { return (i2 === 0 && char0) ? fmtVal(a, { char: true }) : fmtVal(a); }).join('');
        if (callee.name === 'println') txt += '\n';
        api.log(txt, callee.name === 'println');
        return 0;
      }
      if (callee.kind !== 'id') throw sketchError(node.line, 'Only named functions can be called');
      var name = callee.name;
      var args = node.args.map(function (a) { return evalExpr(a, env); });
      switch (name) {
        case 'delay': return 0; // statement-level handled by yielding; in expression position counts as no-op
        case 'pinMode': api.pinMode && api.pinMode(args[0], args[1]); return 0;
        case 'digitalWrite': api.setDigital && api.setDigital(args[0], args[1] ? 1 : 0); return 0;
        case 'digitalRead': return api.digitalRead ? api.digitalRead(args[0]) : 0;
        case 'analogRead': return api.analogRead ? api.analogRead(args[0]) : 0;
        case 'analogWrite': api.setPwm && api.setPwm(args[0], args[1]); return 0;
        case 'millis': return api.millis ? api.millis() : 0;
        case 'micros': return (api.millis ? api.millis() : 0) * 1000;
        case 'pulseIn': return api.pulseIn ? api.pulseIn(args[0], args[1], args[2]) : 0;
        case 'tone': api.tone && api.tone(args[0], args[1]); return 0;
        case 'noTone': api.noTone && api.noTone(args[0]); return 0;
        case 'dhtTemperature': return api.dhtTemperature ? api.dhtTemperature(args[0]) : NaN;
        case 'dhtHumidity': return api.dhtHumidity ? api.dhtHumidity(args[0]) : NaN;
        case 'map': return Math.trunc(args[3] + (args[0] - args[1]) * (args[4] - args[3]) / ((args[2] - args[1]) || 1));
        case 'constrain': return Math.max(args[1], Math.min(args[2], args[0]));
        case 'abs': return Math.abs(args[0]);
        case 'min': return Math.min(args[0], args[1]);
        case 'max': return Math.max(args[0], args[1]);
        case 'pow': return Math.pow(args[0], args[1]);
        case 'sqrt': return Math.sqrt(args[0]);
        case 'random': return args.length >= 2 ? Math.floor(args[0] + rng() * (args[1] - args[0])) : Math.floor(rng() * (args[0] || 1));
        case 'randomSeed': rngState = (Math.floor(+args[0]) || 1) >>> 0; return 0;
        case 'print': api.log(fmtVal(args[0])); return 0;
        case 'println': api.log(fmtVal(args[0]), true); return 0;
      }
      if (funcs[name]) return callUserFunction(name, args, node.line);
      throw sketchError(node.line, 'Unknown function "' + name + '" (built-ins: pinMode, digitalWrite, analogWrite, digitalRead, analogRead, delay, millis, Serial.print/println, map, tone, pulseIn, dhtTemperature, dhtHumidity)');
    }

    var CONSTANTS = { HIGH: 1, LOW: 0, INPUT: 0, OUTPUT: 1, INPUT_PULLUP: 2, LED_BUILTIN: 13, A0: 14, A1: 15, A2: 16, A3: 17, A4: 18, A5: 19, DEC: 10, BIN: 2, OCT: 8, HEX: 16, true: 1, false: 0 };

    function compile() {
      prog = parse(source);
      funcs = {}; globals = new Env(null);
      prog.body.forEach(function (s) { if (s.kind === 'func') funcs[s.name] = s; });
      // execute top-level statements (globals init), function bodies stay unexecuted (BZ-8: never silently drop)
      prog.body.forEach(function (s) {
        if (s.kind !== 'func') runSync(execStmt(s, globals));
      });
      return { functions: Object.keys(funcs) };
    }
    function begin() {
      steps = 0; delayLeft = 0;
      if (funcs.setup) runSync(execStmt(funcs.setup.body, new Env(globals)));
      loopGen = null;
    }
    function makeLoopGen() {
      if (!funcs.loop) throw sketchError(0, 'Sketch has no loop() function');
      return execStmt(funcs.loop.body, new Env(globals));
    }
    function tick(dtMs) {
      steps = 0; // per-tick budget (BG P0-2: lifetime cap killed legit sketches at ~33 s)
      if (!loopGen) loopGen = makeLoopGen();
      var budgetIters = 0;
      while (true) {
        if (delayLeft > 0) { delayLeft -= dtMs; if (delayLeft > 0) return; delayLeft = 0; }
        var r = loopGen.next();
        if (r.done) {
          loopGen = makeLoopGen();
          if (++budgetIters > 100) { delayLeft = 1; return; } // loop without delay: cap restarts per tick
          continue;
        }
        if (r.value && typeof r.value.delay === 'number') { delayLeft = r.value.delay; if (delayLeft <= 0) continue; return; }
      }
    }
    return { compile: compile, begin: begin, tick: tick, funcNames: function () { return Object.keys(funcs); } };
  }

  return { tokenize: tokenize, parse: parse, createRunner: createRunner, fmtVal: fmtVal };
});
