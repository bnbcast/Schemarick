/* Schemarick Sketch interpreter: sandboxed Arduino-subset running inside the Studio tick.
   Generator-based: delay(ms) yields, the Studio advances virtual time per 100 ms tick.
   UMD (window.SchemarickSketch / module.exports) so Node tests can drive it with a mock API. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SchemarickSketch = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var TYPE_WORDS = { int: 1, float: 1, long: 1, short: 1, unsigned: 1, signed: 1, void: 1, bool: 1, boolean: 1, char: 1, byte: 1, const: 1, static: 1, volatile: 1, uint8_t: 1, uint16_t: 1, uint32_t: 1, int8_t: 1, int16_t: 1, int32_t: 1, size_t: 1, double: 1, String: 1, Servo: 1, Stepper: 1, LiquidCrystal: 1, LiquidCrystal_I2C: 1, Adafruit_SSD1306: 1, Adafruit_BME280: 1, Adafruit_BMP280: 1, Adafruit_MCP23017: 1, Adafruit_PWMServoDriver: 1, U8G2: 1, DHT: 1, SoftwareSerial: 1, OneWire: 1, DallasTemperature: 1, IRrecv: 1, IRsend: 1, MFRC522: 1, Adafruit_NeoPixel: 1, PubSubClient: 1, WiFiClient: 1, EthernetClient: 1, StaticJsonDocument: 1, DynamicJsonDocument: 1, JsonDocument: 1, decode_results: 1, CRGB: 1, HardwareSerial: 1, File: 1, IPAddress: 1, WiFiServer: 1, HTTPClient: 1, Adafruit_ST7735: 1, Adafruit_ILI9341: 1, Adafruit_ST7789_TFT: 1, Adafruit_ST7789: 1, TFT_eSPI: 1, TFT_GC9A01: 1, Adafruit_GC9A01: 1, TM1637Display: 1, LedControl: 1 };
  var TEMPLATE_NAMES = { StaticJsonDocument: 1, DynamicJsonDocument: 1, JsonDocument: 1 };
  function sketchError(line, msg, col, code) { var e = new Error(msg); e.line = line; e.col = col || 0; e.code = code || 'error'; e.sketch = true; return e; }
  /* Structural AST equality ignoring source locations (line/col) — used to spot byte-identical
     re-pasted declarations/functions, which are benign and must not warn. */
  function stripLoc(n) {
    if (Array.isArray(n)) return n.map(stripLoc);
    if (n && typeof n === 'object') { var o = {}; for (var k in n) { if (k === 'line' || k === 'col') continue; o[k] = stripLoc(n[k]); } return o; }
    return n;
  }
  function sameAst(a, b) { try { return JSON.stringify(stripLoc(a)) === JSON.stringify(stripLoc(b)); } catch (e) { return false; } }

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
    function colAt(idx) { return idx - src.lastIndexOf('\n', idx - 1); } // 1-based column of a source index
    function isDigit(c) { return c >= '0' && c <= '9'; }
    function isIdStart(c) { return /[A-Za-z_]/.test(c); }
    function isIdChar(c) { return /[A-Za-z0-9_]/.test(c); }
    while (i < src.length) {
      var c = src[i];
      if (c === '\n') { line++; i++; continue; }
      if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
      if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (c === '/' && src[i + 1] === '*') { i += 2; while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') line++; i++; } i += 2; continue; }
      var t0 = i; // token start index (for column numbers in diagnostics)
      if (c === '"') {
        var j = i + 1, s = '';
        while (j < src.length && src[j] !== '"') { if (src[j] === '\\') { s += src[j + 1] === 'n' ? '\n' : src[j + 1]; j += 2; } else { s += src[j]; j++; } }
        if (j >= src.length) throw sketchError(line, 'Unterminated string', colAt(t0), 'syntax');
        tokens.push({ t: 'str', v: s, line: line, col: colAt(t0) }); i = j + 1; continue;
      }
      if (c === "'") {
        var j2 = i + 1, s2 = '';
        while (j2 < src.length && src[j2] !== "'") { s2 += src[j2]; j2++; }
        tokens.push({ t: 'num', v: s2.charCodeAt(0) || 0, char: true, line: line, col: colAt(t0) }); i = j2 + 1; continue;
      }
      if (isDigit(c) || (c === '.' && isDigit(src[i + 1]))) {
        if (c === '0' && (src[i + 1] === 'x' || src[i + 1] === 'X')) {
          var hx = ''; i += 2;
          while (i < src.length && /[0-9a-fA-F]/.test(src[i])) { hx += src[i]; i++; }
          while (i < src.length && /[uUlL]/.test(src[i])) i++;
          tokens.push({ t: 'num', v: parseInt(hx || '0', 16), line: line, col: colAt(t0) }); continue;
        }
        if (c === '0' && (src[i + 1] === 'b' || src[i + 1] === 'B')) {
          var bx = ''; i += 2;
          while (i < src.length && (src[i] === '0' || src[i] === '1')) { bx += src[i]; i++; }
          while (i < src.length && /[uUlL]/.test(src[i])) i++;
          tokens.push({ t: 'num', v: parseInt(bx || '0', 2), line: line, col: colAt(t0) }); continue;
        }
        var num = '', isFloat = false;
        while (i < src.length && (isDigit(src[i]) || src[i] === '.')) { if (src[i] === '.') isFloat = true; num += src[i]; i++; }
        if (src[i] === 'e' || src[i] === 'E') { isFloat = true; num += src[i]; i++; if (src[i] === '+' || src[i] === '-') { num += src[i]; i++; } while (i < src.length && isDigit(src[i])) { num += src[i]; i++; } }
        while (i < src.length && /[uUlLfF]/.test(src[i]) && (src[i] === 'u' || src[i] === 'U' || src[i] === 'l' || src[i] === 'L' || ((src[i] === 'f' || src[i] === 'F') && isFloat))) i++;
        tokens.push({ t: 'num', v: parseFloat(num), float: isFloat, line: line, col: colAt(t0) }); continue; // float flag: 5.0 must stay float for division typing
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
          if (/^-?\d+(\.\d+)?$/.test(mv)) tokens.push({ t: 'num', v: parseFloat(mv), float: mv.indexOf('.') !== -1, line: line, col: colAt(t0) });
          else if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(mv)) tokens.push({ t: 'id', v: mv, line: line, col: colAt(t0) });
          else tokens.push({ t: 'id', v: id, line: line, col: colAt(t0) });
        } else tokens.push({ t: 'id', v: id, line: line, col: colAt(t0) });
        continue;
      }
      var three = src.substr(i, 3);
      if (three === '<<=' || three === '>>=') { tokens.push({ t: 'op', v: three, line: line, col: colAt(t0) }); i += 3; continue; }
      var two = src.substr(i, 2);
      if (['==', '!=', '<=', '>=', '&&', '||', '++', '--', '<<', '>>', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^='].indexOf(two) !== -1) { tokens.push({ t: 'op', v: two, line: line, col: colAt(t0) }); i += 2; continue; }
      if ('+-*/%<>=!(){}[],;.:?&|^~'.indexOf(c) !== -1) { tokens.push({ t: 'op', v: c, line: line, col: colAt(t0) }); i++; continue; }
      throw sketchError(line, 'Unexpected character "' + c + '"', colAt(t0), 'syntax');
    }
    tokens.push({ t: 'eof', v: '', line: line, col: colAt(src.length) });
    return tokens;
  }

  /* ---------------- Parser ---------------- */
  function parse(src) {
    // Preprocess Arduino-isms the subset parser can't represent: template args on known JSON
    // containers, FastLED addLeds<...> calls, and :: scope resolution (MFRC522::MI_OK -> MFRC522.MI_OK).
    src = src.replace(/([A-Za-z_][A-Za-z0-9_]*)\s*<[A-Za-z0-9_,\s:]+>/g, function (m, p1) { return TEMPLATE_NAMES[p1] ? p1 : m; });
    src = src.replace(/(\baddLeds2?|\baddLeds3)\s*<[^<>]*>\s*\(/g, '$1(');
    src = src.replace(/(\w+)::(\w+)/g, '$1.$2');
    var tokens = tokenize(src), pos = 0;
    function peek(k) { return tokens[Math.min(pos + (k || 0), tokens.length - 1)]; }
    function next() { return tokens[pos++]; }
    function expect(v) { var tk = next(); if (tk.v !== v) throw sketchError(tk.line, 'Expected "' + v + '" but found "' + (tk.v || 'end') + '"', tk.col || 0, 'syntax'); return tk; }
    function match(v) { if (peek().v === v) { pos++; return true; } return false; }
    function isTypeAt(p) { var tk = tokens[p]; return tk && tk.t === 'id' && (TYPE_WORDS[tk.v] || tk.v.indexOf('U8G2') === 0); }
    function skipTypes() { while (isTypeAt(pos)) pos++; }
    function captureType() {
      var words = [], p = pos;
      while (isTypeAt(p)) { words.push(tokens[p].v); p++; }
      if (!words.length) return null;
      if (words.indexOf('float') !== -1 || words.indexOf('double') !== -1) return 'float';
      if (words.indexOf('String') !== -1) return 'string';
      if (words.indexOf('char') !== -1) return 'char';
      if (words.indexOf('bool') !== -1 || words.indexOf('boolean') !== -1) return 'bool';
      var coreWords = words.filter(function (w) { return ['const', 'static', 'volatile'].indexOf(w) === -1; });
      var BUILTIN = { int: 1, long: 1, short: 1, unsigned: 1, signed: 1, byte: 1, uint8_t: 1, uint16_t: 1, uint32_t: 1, int8_t: 1, int16_t: 1, int32_t: 1, size_t: 1, void: 1 };
      if (coreWords.length === 1 && !BUILTIN[coreWords[0]]) return coreWords[0]; // library class type (Servo, LiquidCrystal_I2C, ...)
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
      var typeGuess = captureType();
      var isLibType = typeGuess && ['float', 'string', 'char', 'bool', 'int'].indexOf(typeGuess) === -1;
      skipTypes();
      var hadType = pos > save;
      if (peek().t === 'id' && peek(1).v === '(') {
        // lookahead: closing paren followed by '{' => function; ';' with a leading type => prototype
        var scan = pos + 1, depth = 0, isFn = false, isProto = false;
        while (scan < tokens.length) { if (tokens[scan].v === '(') depth++; else if (tokens[scan].v === ')') { depth--; if (!depth) { isFn = tokens[scan + 1] && tokens[scan + 1].v === '{'; isProto = hadType && !isLibType && tokens[scan + 1] && tokens[scan + 1].v === ';'; break; } } scan++; }
        if (isProto && !isFn) { var protoName = peek().v; pos = scan + 1; expect(';'); return { kind: 'proto', name: protoName, line: tk.line }; }
        if (isFn && topLevel) {
          var fname = next().v; expect('('); var params = [], paramTypes = [];
          if (peek().v !== ')') {
            while (true) { var pt2 = captureType(); skipTypes(); var pn = next(); if (pn.t !== 'id') throw sketchError(pn.line, 'Expected parameter name'); params.push(pn.v); paramTypes.push(pt2); if (tokens[pos] && tokens[pos].v === '[') { pos++; expect(']'); } if (!match(',')) break; }
          }
          expect(')');
          return { kind: 'func', name: fname, params: params, paramTypes: paramTypes, retType: typeGuess, body: parseBlock(), line: tk.line };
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
      var rawWords = []; for (var rp0 = pos; isTypeAt(rp0); rp0++) rawWords.push(tokens[rp0].v); // raw type words for sizeof (captureType normalizes long/byte away)
      var declType = captureType();
      skipTypes();
      var decls = [], startLine = peek().line;
      while (true) {
        while (match('*')) {}
        var idTk = next();
        if (idTk.t !== 'id') throw sketchError(idTk.line, 'Expected variable name, found "' + idTk.v + '"');
        var isArr = false, arrInit = null, initE = null, arrSize = null, ctorArgs = null;
        if (match('[')) { isArr = true; if (peek().v !== ']') arrSize = parseExpr(); expect(']'); }
        if (peek().v === '(') { next(); ctorArgs = []; if (peek().v !== ')') { while (true) { ctorArgs.push(parseExpr()); if (!match(',')) break; } } expect(')'); }
        if (match('=')) {
          if (peek().v === '{') { next(); arrInit = []; if (peek().v !== '}') { while (true) { arrInit.push(parseExpr()); if (!match(',')) break; } } expect('}'); }
          else initE = parseExpr();
        }
        decls.push({ name: idTk.v, isArr: isArr, arrInit: arrInit, arrSize: arrSize, init: initE, ctorArgs: ctorArgs, line: idTk.line });
        if (!match(',')) break;
      }
      if (!inFor) expect(';');
      return { kind: 'decl', decls: decls, type: declType, wordsRaw: rawWords, line: startLine };
    }
    function parseExpr() { return parseAssign(); }
    function parseAssign() {
      var left = parseTernary();
      if (peek().v === '=' && left.kind === 'id') { next(); var right = parseAssign(); return { kind: 'assign', name: left.name, value: right, line: left.line }; }
      if (peek().v === '=' && left.kind === 'index') { next(); var rv = parseAssign(); return { kind: 'assignIndex', obj: left.obj, index: left.index, value: rv, line: left.line }; }
      if (peek().v === '=' && left.kind === 'member') { next(); var rm2 = parseAssign(); return { kind: 'assignMember', obj: left.obj, name: left.name, value: rm2, line: left.line }; }
      var cop = peek().v;
      if (cop.length > 1 && cop[cop.length - 1] === '=' && cop !== '==' && cop !== '!=' && cop !== '<=' && cop !== '>=' && (left.kind === 'id' || left.kind === 'index' || left.kind === 'member')) { next(); var rc3 = parseAssign(); return { kind: 'compound', op: cop.slice(0, -1), target: left, value: rc3, line: left.line }; }
      return left;
    }
    function parseTernary() {
      var c = parseOr();
      if (match('?')) { var a = parseAssign(); expect(':'); var b = parseAssign(); return { kind: 'ternary', cond: c, a: a, b: b, line: c.line }; }
      return c;
    }
    function parseOr() { var l = parseAnd(); while (peek().v === '||') { var op = next(); l = { kind: 'bin', op: '||', l: l, r: parseAnd(), line: op.line }; } return l; }
    function parseBitOr() { var l = parseBitXor(); while (peek().v === '|') { var op = next(); l = { kind: 'bin', op: '|', l: l, r: parseBitXor(), line: op.line }; } return l; }
    function parseBitXor() { var l = parseBitAnd(); while (peek().v === '^') { var op = next(); l = { kind: 'bin', op: '^', l: l, r: parseBitAnd(), line: op.line }; } return l; }
    function parseBitAnd() { var l = parseEq(); while (peek().v === '&') { var op = next(); l = { kind: 'bin', op: '&', l: l, r: parseEq(), line: op.line }; } return l; }
    function parseAnd() { var l = parseBitOr(); while (peek().v === '&&') { var op = next(); l = { kind: 'bin', op: '&&', l: l, r: parseBitOr(), line: op.line }; } return l; }
    function parseEq() { var l = parseRel(); while (['==', '!='].indexOf(peek().v) !== -1) { var op = next(); l = { kind: 'bin', op: op.v, l: l, r: parseRel(), line: op.line }; } return l; }
    function parseRel() { var l = parseShift(); while (['<', '>', '<=', '>='].indexOf(peek().v) !== -1) { var op = next(); l = { kind: 'bin', op: op.v, l: l, r: parseShift(), line: op.line }; } return l; }
    function parseShift() { var l = parseAdd(); while (peek().v === '<<' || peek().v === '>>') { var op = next(); l = { kind: 'bin', op: op.v, l: l, r: parseAdd(), line: op.line }; } return l; }
    function parseAdd() { var l = parseMul(); while (peek().v === '+' || peek().v === '-') { var op = next(); l = { kind: 'bin', op: op.v, l: l, r: parseMul(), line: op.line }; } return l; }
    function parseMul() { var l = parseUnary(); while (['*', '/', '%'].indexOf(peek().v) !== -1) { var op = next(); l = { kind: 'bin', op: op.v, l: l, r: parseUnary(), line: op.line }; } return l; }
    function parseUnary() {
      var tk = peek();
      /* Operator checks must require t==='op': a string literal whose VALUE is "!" or "(" etc. is an
         operand, not an operator (pre-existing bug: Serial.println("!") threw Unexpected token ")"). */
      if (tk.t === 'op' && (tk.v === '-' || tk.v === '!')) { next(); return { kind: 'unary', op: tk.v, e: parseUnary(), line: tk.line }; }
      if (tk.t === 'op' && tk.v === '~') { next(); return { kind: 'unary', op: '~', e: parseUnary(), line: tk.line }; }
      if (tk.t === 'op' && tk.v === '&') { next(); return { kind: 'addrOf', e: parseUnary(), line: tk.line }; }
      if (tk.t === 'op' && tk.v === '*') { next(); return { kind: 'deref', e: parseUnary(), line: tk.line }; }
      if (tk.t === 'op' && (tk.v === '++' || tk.v === '--')) { next(); var tgt = parseUnary(); return { kind: 'preinc', op: tk.v, target: tgt, line: tk.line }; }
      if (tk.t === 'op' && tk.v === '(') {
        // C-style cast: '(' type-words [*]* ')' unary — lookahead only; plain grouping falls through untouched
        var cw = [], cp = pos + 1;
        while (isTypeAt(cp)) { cw.push(tokens[cp].v); cp++; }
        var cstar = 0; while (tokens[cp] && tokens[cp].v === '*') { cp++; cstar++; }
        if (cw.length && tokens[cp] && tokens[cp].v === ')') { pos = cp + 1; return { kind: 'cast', words: cw, stars: cstar, e: parseUnary(), line: tk.line }; }
      }
      if (tk.t === 'id' && tk.v === 'sizeof') {
        next();
        if (peek().v === '(') {
          var sw2 = [], sp3 = pos + 1;
          while (isTypeAt(sp3)) { sw2.push(tokens[sp3].v); sp3++; }
          var sstar = 0; while (tokens[sp3] && tokens[sp3].v === '*') { sp3++; sstar++; }
          if (sw2.length && tokens[sp3] && tokens[sp3].v === ')') { pos = sp3 + 1; return { kind: 'sizeofType', words: sw2, stars: sstar, line: tk.line }; }
        }
        return { kind: 'sizeofExpr', e: parseUnary(), line: tk.line };
      }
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
      if (tk.t === 'num') return { kind: 'num', v: tk.v, char: !!tk.char, float: !!tk.float, line: tk.line };
      if (tk.t === 'str') return { kind: 'str', v: tk.v, line: tk.line };
      if (tk.t === 'id' && tk.v === 'new') { var tn2 = next(); if (tn2.t !== 'id') throw sketchError(tn2.line, 'Expected type name after new'); var nargs = []; if (match('(')) { if (peek().v !== ')') { while (true) { nargs.push(parseExpr()); if (!match(',')) break; } } expect(')'); } return { kind: 'newObj', name: tn2.v, args: nargs, line: tk.line }; }
      if (tk.t === 'id') return { kind: 'id', name: tk.v, line: tk.line };
      if (tk.v === '(') { var e = parseExpr(); expect(')'); return e; }
      throw sketchError(tk.line, 'Unexpected token "' + (tk.v || 'end of file') + '"', tk.col || 0, 'syntax');
    }
    return parseProgram();
  }

  /* ---------------- Runtime ---------------- */
  function Env(parent) { this.vars = new Map(); this.types = new Map(); this.typesRaw = new Map(); this.parent = parent || null; }
  Env.prototype.get = function (name) { var e = this; while (e) { if (e.vars.has(name)) return e.vars.get(name); e = e.parent; } return undefined; };
  Env.prototype.declare = function (name, v, type, rawWords) { this.vars.set(name, v); if (type) this.types.set(name, type); if (rawWords && rawWords.length) this.typesRaw.set(name, rawWords); };
  Env.prototype.typeOf = function (name) { var e = this; while (e) { if (e.types.has(name)) return e.types.get(name); e = e.parent; } return null; };
  Env.prototype.typeRawOf = function (name) { var e = this; while (e) { if (e.typesRaw.has(name)) return e.typesRaw.get(name); e = e.parent; } return null; };
  Env.prototype.assign = function (name, v, line) { var e = this; while (e) { if (e.vars.has(name)) { var cv = coerceVal(v, e.types.get(name)); e.vars.set(name, cv); return cv; } e = e.parent; } throw sketchError(line || 0, 'Assignment to undeclared variable "' + name + '" (declare it first, e.g. int ' + name + ' = 0;)'); };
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

  /* ---------------- Arduino library shims (batch 28) ----------------
     Factories receive the runner api and return plain objects whose methods sketches call via
     member-call evaluation. Display libraries funnel text into api.setDisplayLines; Servo/Stepper/
     NeoPixel drive sim pins/strip state; Wire bytes route to api.i2cSend. Unknown library types
     fall back to a permissive stub proxy so sketches keep running instead of erroring. */
  function stubObj() {
    var fn = function () { return stub; };
    var stub = new Proxy(fn, {
      get: function (t, p) {
        if (p === Symbol.toPrimitive) return function () { return 0; };
        if (p === 'then') return undefined;
        return function () { return stub; };
      },
      apply: function () { return stub; }
    });
    return stub;
  }
  function pixColor(c) {
    if (c == null) return { r: 0, g: 0, b: 0 };
    if (typeof c === 'object') return { r: Math.trunc(+c.r || 0), g: Math.trunc(+c.g || 0), b: Math.trunc(+c.b || 0) };
    var n = Math.trunc(+c || 0);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function makeTextDisplay(api, rowsDef, colsDef) {
    var rows = rowsDef || 2, cols = colsDef || 16;
    var buf = [], cur = { x: 0, y: 0 };
    function reset() { buf = []; for (var i = 0; i < rows; i++) buf.push(''); cur = { x: 0, y: 0 }; }
    reset();
    function flush() { if (api.setDisplayLines) api.setDisplayLines(buf.map(function (r) { return String(r).replace(/\s+$/, ''); })); }
    function putText(txt) {
      String(txt).split('').forEach(function (ch) {
        if (ch === '\n') { cur.y = Math.min(rows - 1, cur.y + 1); cur.x = 0; return; }
        if (cur.y < 0 || cur.y >= rows) return;
        var line = buf[cur.y] || '';
        while (line.length < cur.x) line += ' ';
        buf[cur.y] = line.slice(0, cur.x) + ch + line.slice(cur.x + 1);
        cur.x++;
        if (cur.x >= cols) { cur.x = 0; cur.y = Math.min(rows - 1, cur.y + 1); }
      });
      flush();
    }
    return {
      _reset: reset, _flush: flush, _put: putText,
      _cur: function () { return cur; },
      _setRows: function (r, c) { if (r) rows = r; if (c) cols = c; reset(); },
      print: function () { putText(Array.prototype.map.call(arguments, function (a) { return fmtVal(a); }).join('')); },
      println: function () { putText(Array.prototype.map.call(arguments, function (a) { return fmtVal(a); }).join('') + '\n'); },
      write: function (v) { putText(typeof v === 'number' ? String.fromCharCode(v & 255) : String(v)); return 1; }
    };
  }
  function makeLCD(api, colsDef, rowsDef) {
    var d = makeTextDisplay(api, rowsDef || 2, colsDef || 16);
    function noop() {}
    d.begin = function (cols, rows) { d._setRows(rows || 2, cols || 16); };
    d.init = d.begin;
    d.setCursor = function (x, y) { var c = d._cur(); c.x = x | 0; c.y = y | 0; };
    d.clear = function () { d._reset(); d._flush(); };
    d.home = function () { var c = d._cur(); c.x = 0; c.y = 0; };
    d.createChar = noop; d.display = noop; d.noDisplay = noop; d.cursor = noop; d.noCursor = noop;
    d.blink = noop; d.noBlink = noop; d.autoscroll = noop; d.noAutoscroll = noop;
    d.setBacklight = noop; d.backlight = noop; d.noBacklight = noop; d.scrollDisplayLeft = noop; d.scrollDisplayRight = noop;
    return d;
  }
  function makeSSD1306(api) {
    var d = makeTextDisplay(api, 8, 21);
    var size = 1;
    function noop() {}
    d.begin = function () { d._flush(); return true; };
    d.clearDisplay = function () { d._reset(); };
    d.display = function () { d._flush(); };
    d.setCursor = function (x, y) { var c = d._cur(); c.x = Math.round((x | 0) / 6); c.y = Math.max(0, Math.min(7, Math.floor((y | 0) / (8 * size)))); };
    d.setTextSize = function (s) { size = Math.max(1, s | 0); };
    d.setTextColor = noop; d.setTextWrap = noop; d.invertDisplay = noop;
    d.drawPixel = noop; d.drawLine = noop; d.drawRect = noop; d.fillRect = noop; d.drawCircle = noop; d.fillCircle = noop; d.drawBitmap = noop; d.drawRoundRect = noop; d.fillRoundRect = noop; d.drawTriangle = noop; d.fillTriangle = noop; d.drawChar = noop; d.cp437 = noop;
    d.startScrollRight = noop; d.startScrollLeft = noop; d.stopScroll = noop; d.dim = noop; d.enableDisplay = noop;
    return d;
  }
  function makeU8g2(api) {
    var d = makeTextDisplay(api, 8, 21);
    function noop() {}
    d.begin = function () { return true; };
    d.clearBuffer = function () { d._reset(); };
    d.sendBuffer = function () { d._flush(); };
    d.clear = function () { d._reset(); d._flush(); };
    d.setFont = noop; d.setFontDirection = noop; d.setColorIndex = noop; d.setDrawColor = noop;
    d.setCursor = function (x, y) { var c = d._cur(); c.x = Math.round((x | 0) / 6); c.y = Math.max(0, Math.min(7, Math.floor((y | 0) / 10))); };
    d.drawStr = function (x, y, str) { var c = d._cur(); c.x = Math.round((x | 0) / 6); c.y = Math.max(0, Math.min(7, Math.floor((y | 0) / 10))); d._put(String(str == null ? '' : str)); };
    d.drawUTF8 = d.drawStr;
    d.drawFrame = noop; d.drawBox = noop; d.drawHLine = noop; d.drawVLine = noop; d.drawPixel = noop; d.drawCircle = noop; d.drawDisc = noop; d.drawLine = noop;
    d.setPowerSave = noop; d.enable = noop; d.disable = noop; d.setBusClock = noop;
    return d;
  }
  /* TFT graphics (Adafruit ST7735/ILI9341/ST7789, TFT_eSPI, GC9A01): draw calls are RECORDED as
     ops and flushed to the scene (api.setTftOps) so the module glass shows exactly what the sketch
     drew — fillRect/drawRect/lines/circles/triangles/text. Bitmaps are not rendered (honest noop). */
  function makeTftGfx(api, defW, defH) {
    var W = defW || 240, H = defH || 240, ops = [], bg = 0, cur = { x: 0, y: 0 }, tSize = 1, tColor = 0xFFFF;
    function flush() { if (api.setTftOps) api.setTftOps({ w: W, h: H, bg: bg, rot: 0, ops: ops.slice(-400) }); }
    function op(o) { ops.push(o); if (ops.length > 400) ops.splice(0, ops.length - 400); flush(); }
    function num(v) { return +v || 0; }
    function textOp(str) {
      var lines = String(str).split('\n');
      lines.forEach(function (ln, li) {
        if (ln) op({ k: 'text', x: cur.x, y: cur.y + li * 8 * tSize, s: ln, c: tColor, size: tSize });
      });
      cur.x += lines[lines.length - 1].length * 6 * tSize; cur.y += (lines.length - 1) * 8 * tSize;
    }
    var d = {
      begin: function () { flush(); return true; }, init: function () { flush(); return true; }, initR: function () { flush(); return true; },
      fillScreen: function (c) { ops = []; bg = c == null ? 0 : c; flush(); },
      fillRect: function (x, y, w, h, c) { op({ k: 'fr', x: num(x), y: num(y), w: num(w), h: num(h), c: c }); },
      drawRect: function (x, y, w, h, c) { op({ k: 'dr', x: num(x), y: num(y), w: num(w), h: num(h), c: c }); },
      fillRoundRect: function (x, y, w, h, r, c) { op({ k: 'frr', x: num(x), y: num(y), w: num(w), h: num(h), r: num(r), c: c }); },
      drawRoundRect: function (x, y, w, h, r, c) { op({ k: 'drr', x: num(x), y: num(y), w: num(w), h: num(h), r: num(r), c: c }); },
      drawLine: function (x, y, x2, y2, c) { op({ k: 'ln', x: num(x), y: num(y), x2: num(x2), y2: num(y2), c: c }); },
      drawFastHLine: function (x, y, w, c) { op({ k: 'ln', x: num(x), y: num(y), x2: num(x) + num(w), y2: num(y), c: c }); },
      drawFastVLine: function (x, y, h, c) { op({ k: 'ln', x: num(x), y: num(y), x2: num(x), y2: num(y) + num(h), c: c }); },
      drawPixel: function (x, y, c) { op({ k: 'px', x: num(x), y: num(y), c: c }); },
      fillCircle: function (x, y, r, c) { op({ k: 'fc', x: num(x), y: num(y), r: num(r), c: c }); },
      drawCircle: function (x, y, r, c) { op({ k: 'dc', x: num(x), y: num(y), r: num(r), c: c }); },
      fillTriangle: function (x0, y0, x1, y1, x2, y2, c) { op({ k: 'ft', p: [num(x0), num(y0), num(x1), num(y1), num(x2), num(y2)], c: c }); },
      drawTriangle: function (x0, y0, x1, y1, x2, y2, c) { op({ k: 'dt', p: [num(x0), num(y0), num(x1), num(y1), num(x2), num(y2)], c: c }); },
      setRotation: function (r) { if ((r & 1) && W !== H) { var t = W; W = H; H = t; } flush(); },
      setCursor: function (x, y) { cur = { x: num(x), y: num(y) }; },
      setTextSize: function (s) { tSize = Math.max(1, num(s) || 1); },
      setTextColor: function (c) { tColor = c; },
      setTextWrap: function () {}, setTextDatum: function () {}, cp437: function () {}, invertDisplay: function () {}, setSwapBytes: function () {},
      drawString: function (s, x, y, size, c) { op({ k: 'text', x: num(x), y: num(y), s: String(s == null ? '' : s), c: c == null ? tColor : c, size: Math.max(1, num(size) || tSize) }); },
      drawCentreString: function (s, x, y, size, c) { var str = String(s == null ? '' : s), sz = Math.max(1, num(size) || tSize); op({ k: 'text', x: num(x) - str.length * 3 * sz, y: num(y), s: str, c: c == null ? tColor : c, size: sz }); },
      drawRightString: function (s, x, y, size, c) { var str2 = String(s == null ? '' : s), sz2 = Math.max(1, num(size) || tSize); op({ k: 'text', x: num(x) - str2.length * 6 * sz2, y: num(y), s: str2, c: c == null ? tColor : c, size: sz2 }); },
      drawBitmap: function () {}, drawXBitmap: function () {}, drawRGBBitmap: function () {}, pushImage: function () {}, drawImage: function () {},
      width: function () { return W; }, height: function () { return H; },
      print: function () { textOp(Array.prototype.map.call(arguments, function (a) { return fmtVal(a); }).join('')); },
      println: function () { textOp(Array.prototype.map.call(arguments, function (a) { return fmtVal(a); }).join('') + '\n'); cur.x = 0; },
      write: function (v) { textOp(typeof v === 'number' ? String.fromCharCode(v & 255) : String(v)); return 1; }
    };
    return d;
  }
  function makeJsonDoc() {
    var doc = {};
    doc.createNestedObject = function () { return {}; };
    doc.createNestedArray = function () { return []; };
    doc.toJsonString = function () { return JSON.stringify(doc); };
    doc.capacity = function () { return 1024; };
    doc.memoryUsage = function () { return 0; };
    doc.shouldFlush = function () { return false; };
    doc.clear = function () { Object.keys(doc).forEach(function (k) { if (typeof doc[k] !== 'function') delete doc[k]; }); };
    return doc;
  }
  function makeMFRC522Inst(api, ssPin, rstPin) {
    // Honest MFRC522 library surface over the SPI bus model (register file + FIFO + card engine in studio-sim).
    var ss = ssPin != null ? +ssPin : 10;
    var inst = {
      uid: { uidByte: [], size: 0 }, sak: 0, type: 0,
      PCD_Init: function () {
        if (!api || !api.spiTransfer) return;
        wr(0x01, 0x0F); // soft reset
        wr(0x2A, 0x8D); wr(0x2B, 0x3E); wr(0x2D, 30); wr(0x2C, 0); // TMode/TPre/TReload
        wr(0x15, 0x40); // TxASKReg 100% ASK
        wr(0x11, 0x3D); // ModeReg
        this.PCD_AntennaOn();
      },
      PCD_AntennaOn: function () { var v = rd(0x14); if ((v & 3) !== 3) wr(0x14, v | 3); },
      PCD_AntennaOff: function () { wr(0x14, rd(0x14) & ~3); },
      PCD_GetVersion: function () { return api && api.spiTransfer ? rd(0x37) : 0; },
      PCD_DumpVersionToSerial: function () { if (api && api.log) api.log('MFRC522 version 0x' + ('0' + rd(0x37).toString(16)).slice(-2).toUpperCase()); },
      PICC_IsNewCardPresent: function () {
        if (!api || !api.spiTransfer) return false;
        var ver = rd(0x37);
        if (ver !== 0x91 && ver !== 0x92) return false; // dead/absent chip reads 0xFF everywhere - real lib init rejects it too
        var irq = transceive([0x26], 0x87); // REQA
        return !!(irq & 0x20) && rd(0x0A) >= 2;
      },
      PICC_ReadCardSerial: function () {
        if (!api || !api.spiTransfer) return false;
        var ver2 = rd(0x37);
        if (ver2 !== 0x91 && ver2 !== 0x92) return false;
        var irq = transceive([0x93, 0x20], 0x00); // anticollision + select
        if (!(irq & 0x20) || rd(0x0A) < 6) return false;
        var bytes = []; for (var i = 0; i < 6; i++) bytes.push(rd(0x09));
        this.uid.uidByte = bytes.slice(0, 4); this.uid.size = 4; this.sak = bytes[5];
        return true;
      },
      PICC_GetType: function () { return this.sak || 0; },
      PICC_HaltA: function () { if (api && api.spiTransfer) transceive([0x50, 0x00], 0x00); },
      PCD_StopCrypto1: function () { if (api && api.spiTransfer) wr(0x08, rd(0x08) & ~8); },
      PICC_DumpToSerial: function () {
        if (this.uid.size && api && api.log) api.log('UID: ' + this.uid.uidByte.map(function (b) { return ('0' + b.toString(16)).slice(-2).toUpperCase(); }).join(' '));
      }
    };
    function xf(bytes) {
      if (api.setDigital) api.setDigital(ss, 0);
      var o = bytes.map(function (b) { return api.spiTransfer(b) & 255; });
      if (api.setDigital) api.setDigital(ss, 1);
      return o;
    }
    function rd(r) { return xf([0x80 | ((r << 1) & 0x7E), 0])[1]; }
    function wr(r, v) { xf([(r << 1) & 0x7E, v & 255]); }
    function transceive(bytes, framing) {
      wr(0x0A, 0x80); // FlushFIFO
      bytes.forEach(function (b) { wr(0x09, b); });
      wr(0x0D, framing);
      wr(0x01, 0x0C); // Transceive
      return rd(0x04); // ComIrqReg
    }
    void rstPin;
    return inst;
  }
  function makeNeoPixel(api, n) {
    var pixels = [], brightness = 255;
    for (var i = 0; i < n; i++) pixels.push({ r: 0, g: 0, b: 0 });
    return {
      begin: function () {},
      setPixelColor: function (idx, c) { pixels[Math.max(0, Math.min(pixels.length - 1, idx | 0))] = pixColor(c); },
      getPixelColor: function (idx) { var c = pixels[idx | 0] || { r: 0, g: 0, b: 0 }; return ((c.r & 255) << 16) | ((c.g & 255) << 8) | (c.b & 255); },
      setBrightness: function (b) { brightness = Math.max(0, Math.min(255, +b || 0)); },
      getBrightness: function () { return brightness; },
      show: function () { if (api.stripShow) api.stripShow(pixels, brightness); },
      clear: function () { for (var j = 0; j < pixels.length; j++) pixels[j] = { r: 0, g: 0, b: 0 }; if (api.stripShow) api.stripShow(pixels, brightness); },
      Color: function (r, g, b) { return ((Math.trunc(+r || 0) & 255) << 16) | ((Math.trunc(+g || 0) & 255) << 8) | (Math.trunc(+b || 0) & 255); },
      numPixels: function () { return pixels.length; }
    };
  }
  /* Adafruit_BME280 / Adafruit_BMP280: honest driver over the I2C bus model (chip-id check, calibration
     readback, datasheet integer compensation — same algorithm the sim inverts to synthesize raw ADCs). */
  function makeAdafruitBME280(api, isBmp) {
    var addr = 0x76, cal = null, tfine = 0;
    var idiv2 = function (a, b) { return Math.trunc(a / b); };
    function rdRegs(reg, n) { if (!api.i2cWrite || api.i2cWrite(addr, [reg]) !== 0) return null; var b = api.i2cRead(addr, n); return b && b.length >= n ? b : null; }
    function wrReg(reg, v) { return api.i2cWrite ? api.i2cWrite(addr, [reg, v & 255]) : 2; }
    function u16le(r) { var b = rdRegs(r, 2); return b ? b[0] | (b[1] << 8) : 0; }
    function s16le(r) { var v = u16le(r); return v >= 32768 ? v - 65536 : v; }
    function s8at(r) { var b = rdRegs(r, 1); var v = b ? b[0] : 0; return v >= 128 ? v - 256 : v; }
    function readTempC() {
      var b = rdRegs(0xFA, 3); if (!b || !cal) return NaN;
      var adcT = (b[0] << 12) | (b[1] << 4) | (b[2] >> 4);
      var v1 = Math.trunc(adcT / 8) - cal.T1 * 2; v1 = idiv2(v1 * cal.T2, 2048);
      var v2 = Math.trunc(adcT / 16) - cal.T1; v2 = idiv2(idiv2(v2 * v2, 4096) * cal.T3, 16384);
      tfine = v1 + v2;
      return idiv2(tfine * 5 + 128, 256) / 100;
    }
    return {
      begin: function (a) {
        if (a != null) addr = a;
        var idB = rdRegs(0xD0, 1);
        if (!idB || idB[0] !== (isBmp ? 0x58 : 0x60)) return false;
        wrReg(0xE0, 0xB6); // soft reset
        cal = {
          T1: u16le(0x88), T2: s16le(0x8A), T3: s16le(0x8C),
          P1: u16le(0x8E), P2: s16le(0x90), P3: s16le(0x92), P4: s16le(0x94), P5: s16le(0x96), P6: s16le(0x98), P7: s16le(0x9A), P8: s16le(0x9C), P9: s16le(0x9E),
          H1: (rdRegs(0xA1, 1) || [0])[0], H2: s16le(0xE1), H3: s8at(0xE3),
          H4: (s8at(0xE4) << 4) | ((rdRegs(0xE5, 1) || [0])[0] & 15),
          H5: (s8at(0xE6) << 4) | ((rdRegs(0xE5, 1) || [0])[0] >> 4),
          H6: s8at(0xE7)
        };
        wrReg(0xF2, 1); // ctrl_hum: osrs_h x1
        wrReg(0xF4, 0x27); // ctrl_meas: osrs_t x1, osrs_p x1, normal
        return true;
      },
      readTemperature: function () { return readTempC(); },
      readPressure: function () {
        if (!cal) return NaN;
        readTempC();
        var b = rdRegs(0xF7, 3); if (!b) return NaN;
        var adcP = (b[0] << 12) | (b[1] << 4) | (b[2] >> 4);
        var var1 = tfine - 128000;
        var var2 = var1 * var1 * cal.P6;
        var2 = var2 + ((var1 * cal.P5) * 131072);
        var2 = var2 + (cal.P4 * 34359738368);
        var1 = idiv2(var1 * var1 * cal.P3, 256) + (var1 * cal.P2 * 4096);
        var1 = idiv2((140737488355328 + var1) * cal.P1, 8589934592);
        if (!var1) return 0;
        var var4 = 1048576 - adcP;
        var4 = idiv2(((var4 * 2147483648) - var2) * 3125, var1);
        var1 = idiv2(cal.P9 * idiv2(var4, 8192) * idiv2(var4, 8192), 33554432);
        var2 = idiv2(cal.P8 * var4, 524288);
        var4 = idiv2(var4 + var1 + var2, 256) + (cal.P7 * 16);
        return var4 / 256;
      },
      readHumidity: function () {
        if (!cal || isBmp) return NaN;
        readTempC();
        var b = rdRegs(0xFD, 2); if (!b) return NaN;
        var adcH = (b[0] << 8) | b[1];
        var var1 = tfine - 76800;
        var var5 = idiv2(((adcH * 16384) - (cal.H4 * 1048576) - (cal.H5 * var1)) + 16384, 32768);
        var var2 = idiv2(var1 * cal.H6, 1024);
        var var3 = idiv2(var1 * cal.H3, 2048);
        var var4 = idiv2(var2 * (var3 + 32768), 1024) + 2097152;
        var2 = idiv2((var4 * cal.H2) + 8192, 16384);
        var3 = var5 * var2;
        var4 = idiv2(idiv2(var3, 32768) * idiv2(var3, 32768), 128);
        var5 = var3 - idiv2(var4 * cal.H1, 16);
        var5 = var5 < 0 ? 0 : var5;
        var5 = var5 > 419430400 ? 419430400 : var5;
        return idiv2(var5, 4096) / 1024;
      },
      readAltitude: function (seaLevel) {
        var sl = seaLevel != null ? seaLevel : 1013.25;
        return 44330 * (1 - Math.pow((this.readPressure() / 100) / sl, 0.1903));
      }
    };
  }
  /* Adafruit_MCP23017: shadowed IODIR/OLAT over the bus register model. */
  function makeMCP23017(api) {
    var addr = 0x20, iodir = [0xFF, 0xFF], olat = [0, 0];
    function wr(r, v) { return api.i2cWrite ? api.i2cWrite(addr, [r, v & 255]) : 2; }
    function rd(r) { if (!api.i2cWrite || api.i2cWrite(addr, [r]) !== 0) return 0; var b = api.i2cRead(addr, 1); return b && b.length ? b[0] : 0; }
    return {
      begin: function (a) {
        if (a != null) addr = a;
        if (wr(0x00, rd(0x00)) !== 0) return false; // probe: NACK when no device on the bus
        iodir = [rd(0x00), rd(0x01)]; olat = [rd(0x14), rd(0x15)];
        return true;
      },
      pinMode: function (pin, mode) { var bk = pin > 7 ? 1 : 0, bit = pin & 7; if (mode === 0) iodir[bk] |= (1 << bit); else iodir[bk] &= ~(1 << bit); wr(bk ? 0x01 : 0x00, iodir[bk]); },
      digitalWrite: function (pin, val) { var bk = pin > 7 ? 1 : 0, bit = pin & 7; if (val) olat[bk] |= (1 << bit); else olat[bk] &= ~(1 << bit); wr(bk ? 0x15 : 0x14, olat[bk]); },
      digitalRead: function (pin) { var bk = pin > 7 ? 1 : 0, bit = pin & 7; return (rd(bk ? 0x13 : 0x12) >> bit) & 1; },
      readGPIO: function (bank) { return rd(bank ? 0x13 : 0x12); },
      writeGPIO: function (bank, v) { olat[bank] = v & 255; wr(bank ? 0x15 : 0x14, olat[bank]); }
    };
  }
  /* Adafruit_PWMServoDriver (PCA9685): MODE1 AI-on + PRESCALE programming over the bus model. */
  function makePWMServo(api) {
    var addr = 0x40, freqHz = 50;
    function wr(r, v) { return api.i2cWrite ? api.i2cWrite(addr, [r, v & 255]) : 2; }
    function rd(r) { if (!api.i2cWrite || api.i2cWrite(addr, [r]) !== 0) return 0; var b = api.i2cRead(addr, 1); return b && b.length ? b[0] : 0; }
    var self = {
      begin: function (a) { if (a != null) addr = a; return wr(0x00, 0x20) === 0; }, // MODE1: AI on, awake
      setPWMFreq: function (f) {
        freqHz = f;
        var prescale = Math.round(25000000 / (4096 * f)) - 1;
        var old = rd(0x00);
        wr(0x00, (old & 0x7F) | 0x10); // sleep during prescale write
        wr(0xFE, prescale);
        wr(0x00, old);
      },
      setPWM: function (ch, on, off) { if (api.i2cWrite) api.i2cWrite(addr, [0x06 + 4 * ch, on & 255, (on >> 8) & 255, off & 255, (off >> 8) & 255]); },
      setPin: function (ch, val, invert) { if (invert) this.setPWM(ch, 4095 - val, 4095); else this.setPWM(ch, 0, val); },
      writeMicroseconds: function (ch, us) { this.setPWM(ch, 0, Math.round(us * freqHz * 4096 / 1000000)); }
    };
    return self;
  }
  var LIB_FACTORIES = {
    Servo: function (api) {
      var pin = -1, deg = 90;
      return {
        attach: function (p) { pin = p; },
        detach: function () {},
        write: function (v) { deg = +v || 0; if (pin >= 0 && api.setPwm) api.setPwm(pin, Math.round(Math.max(0, Math.min(180, deg)) / 180 * 255)); },
        writeMicroseconds: function (us) { var u = +us || 1500; deg = Math.max(0, Math.min(180, (u - 500) / 2000 * 180)); if (pin >= 0 && api.setPwm) api.setPwm(pin, Math.round(Math.max(0, Math.min(255, (u - 500) / 2000 * 255)))); },
        read: function () { return Math.round(deg); },
        readMicroseconds: function () { return Math.round(500 + deg / 180 * 2000); }
      };
    },
    Stepper: function (api, args) {
      var stepsPerRev = (+args[0] || 200), angle = 0;
      return {
        setSpeed: function () {},
        step: function (n) { angle += (+n || 0) * 360 / stepsPerRev; if (api.stepperStep) api.stepperStep(+n || 0); }, // drive the scene stepper
        rotate: function (d) { angle += +d || 0; if (api.stepperStep) api.stepperStep((+d || 0) * stepsPerRev / 360); },
        getStepsPerRev: function () { return stepsPerRev; }
      };
    },
    LiquidCrystal: function (api) { return makeLCD(api, 16, 2); },
    LiquidCrystal_I2C: function (api, args) { return makeLCD(api, +args[1] || 16, +args[2] || 2); },
    Adafruit_SSD1306: function (api) { return makeSSD1306(api); },
    Adafruit_ST7735: function (api) { return makeTftGfx(api, 128, 160); },
    Adafruit_ILI9341: function (api) { return makeTftGfx(api, 320, 240); },
    Adafruit_ST7789_TFT: function (api) { return makeTftGfx(api, 240, 240); },
    Adafruit_ST7789: function (api) { return makeTftGfx(api, 240, 240); },
    TFT_eSPI: function (api) { return makeTftGfx(api, 320, 240); },
    TFT_GC9A01: function (api) { return makeTftGfx(api, 240, 240); },
    Adafruit_GC9A01: function (api) { return makeTftGfx(api, 240, 240); },
    TM1637Display: function (api) {
      var seg2ch = { 0x3F: '0', 0x06: '1', 0x5B: '2', 0x4F: '3', 0x66: '4', 0x6D: '5', 0x7D: '6', 0x07: '7', 0x7F: '8', 0x6F: '9', 0x77: 'A', 0x7C: 'b', 0x39: 'C', 0x5E: 'd', 0x79: 'E', 0x71: 'F', 0x00: ' ', 0x40: '-' };
      var digits = [' ', ' ', ' ', ' '], bright = 5, colon = true;
      function flush() { if (api.setTm1637) api.setTm1637({ digits: digits.join(''), colon: colon, brightness: bright }); }
      function putStr(str, segPos) { var s = String(str); for (var i = 0; i < s.length && segPos + i < 4; i++) digits[segPos + i] = s[i]; }
      return {
        begin: function () {}, setBrightness: function (b) { bright = Math.max(0, Math.min(7, Math.round(+b || 0))); flush(); },
        setClockPin: function () {}, setDioPin: function () {}, clear: function () { digits = [' ', ' ', ' ', ' ']; flush(); },
        showNumberDec: function (n, dots, leadZeros, len, segPos) {
          var ln = Math.max(0, Math.min(4, Math.round(+len || 4))), sp = Math.max(0, Math.min(3, Math.round(+segPos || 0)));
          var s = String(Math.max(0, Math.floor(Math.abs(+n || 0))));
          while (s.length < ln) s = leadZeros ? '0' + s : ' ' + s;
          s = s.slice(-ln); putStr(s, sp); colon = ((+dots || 0) & 0x02) === 0x02 || colon; flush();
        },
        showNumberHexEx: function (n, dots, leadZeros, ln2, segPos) { this.showNumberDec(n, dots, leadZeros, ln2, segPos); },
        showHexNumEx: function (n, dots, leadZeros, ln2, segPos) { var s = (Math.floor(Math.abs(+n || 0))).toString(16).toUpperCase(), ln3 = Math.max(1, Math.min(4, Math.round(+ln2 || 4))), sp = Math.max(0, Math.min(3, Math.round(+segPos || 0))); while (s.length < ln3) s = leadZeros ? '0' + s : ' ' + s; putStr(s.slice(-ln3), sp); flush(); },
        displayByte: function (seg, data) { var m = Math.round(+data || 0) & 0x7F; if (seg >= 0 && seg < 4) digits[seg] = seg2ch[m] != null ? seg2ch[m] : '?'; flush(); },
        setSegments: function (segs) { (segs || []).slice(0, 4).forEach(function (b, i) { var m = (Math.round(+b || 0) & 0x7F); digits[i] = seg2ch[m] != null ? seg2ch[m] : '?'; }); flush(); }
      };
    },
    LedControl: function (api) {
      var digits = [' ', ' ', ' ', ' ', ' ', ' ', ' ', ' '], leds = [], inten = 8, on = true, i, j;
      for (i = 0; i < 8; i++) { leds.push([false, false, false, false, false, false, false, false]); }
      function flush() { if (api.setMax7219) api.setMax7219({ digits: digits.slice(), leds: leds.map(function (r) { return r.slice(); }), intensity: inten, on: on }); }
      return {
        shutdown: function (a, off) { on = !off; flush(); },
        setIntensity: function (a, v) { inten = Math.max(0, Math.min(15, Math.round(+v || 0))); flush(); },
        setScanLimit: function () {},
        setDigit: function (a, d, v, dp) { if (d >= 0 && d < 8) digits[d] = '0123456789AbCdEF'[Math.round(+v || 0) & 15]; flush(); },
        setChar: function (a, d, c, dp) { if (d >= 0 && d < 8) digits[d] = String(c == null ? ' ' : c).charAt(0) || ' '; flush(); },
        setLed: function (a, row, col, state) { if (row >= 0 && row < 8 && col >= 0 && col < 8) leds[row][col] = !!state; flush(); },
        setRow: function (a, row, v) { if (row >= 0 && row < 8) { var vv = Math.round(+v || 0) & 255; for (var c = 0; c < 8; c++) leds[row][c] = (vv >> (7 - c)) & 1; } flush(); },
        setColumn: function (a, col, v) { if (col >= 0 && col < 8) { var vv2 = Math.round(+v || 0) & 255; for (var r2 = 0; r2 < 8; r2++) leds[r2][col] = (vv2 >> (7 - r2)) & 1; } flush(); },
        clearDisplay: function () { digits = [' ', ' ', ' ', ' ', ' ', ' ', ' ', ' ']; leds = leds.map(function () { return [false, false, false, false, false, false, false, false]; }); flush(); }
      };
    },
    DHT: function (api, args) {
      var pin = +args[0] || 0;
      return {
        begin: function () {},
        readTemperature: function (fahrenheit) { var t = api.dhtTemperature ? api.dhtTemperature(pin) : NaN; return fahrenheit ? t * 9 / 5 + 32 : t; },
        readHumidity: function () { return api.dhtHumidity ? api.dhtHumidity(pin) : NaN; },
        read: function () { var t = api.dhtTemperature ? api.dhtTemperature(pin) : NaN; return isNaN(t) ? 0 : 1; },
        readHeatIndex: function (t, h) { return +t + 0.5 * ((+h || 0) - 40) * 0.05; }
      };
    },
    SoftwareSerial: function (api) {
      return {
        begin: function () {},
        print: function () { api.log(Array.prototype.map.call(arguments, function (a) { return fmtVal(a); }).join('')); },
        println: function () { api.log(Array.prototype.map.call(arguments, function (a) { return fmtVal(a); }).join(''), true); },
        write: function (v) { api.log(typeof v === 'number' ? String.fromCharCode(v & 255) : String(v)); return 1; },
        read: function () { return -1; },
        available: function () { return 0; },
        listen: function () { return true; },
        isListening: function () { return true; },
        flush: function () {}
      };
    },
    OneWire: function () {
      return { reset: function () { return 1; }, select: function () {}, skip: function () { return 0; }, write: function () {}, read: function () { return 255; }, search: function () { return false; }, crc8: function () { return 0; } };
    },
    DallasTemperature: function (api) {
      return {
        begin: function () {}, requestTemperatures: function () {}, setResolution: function () {}, setWaitForConversion: function () {},
        getTempCByIndex: function () { return api.tempC ? api.tempC() : 24; },
        getTempC: function () { return api.tempC ? api.tempC() : 24; },
        getTempFByIndex: function () { var t = api.tempC ? api.tempC() : 24; return t * 9 / 5 + 32; }
      };
    },
    IRrecv: function () {
      return { begin: function () {}, decode: function () { return false; }, resume: function () {}, enableIRIn: function () {}, disableIRIn: function () {}, read: function () { return -1; } };
    },
    IRsend: function (api) {
      function lg(m) { if (api.log) api.log('[IR] ' + m); }
      return { begin: function () {}, sendNEC: function (code) { lg('NEC ' + code); }, sendSony: function (code) { lg('SONY ' + code); }, sendRC5: function (code) { lg('RC5 ' + code); }, sendRaw: function () {}, mark: function () {}, space: function () {} };
    },
    MFRC522: function (api, args) { return makeMFRC522Inst(api, args && args[0], args && args[1]); },
    Adafruit_BME280: function (api) { return makeAdafruitBME280(api, false); },
    Adafruit_BMP280: function (api) { return makeAdafruitBME280(api, true); },
    Adafruit_MCP23017: function (api) { return makeMCP23017(api); },
    Adafruit_PWMServoDriver: function (api) { return makePWMServo(api); },
    Adafruit_NeoPixel: function (api, args) { return makeNeoPixel(api, +args[0] || 0); },
    PubSubClient: function (api) {
      return {
        setServer: function () {}, setCallback: function () {}, setBufferSize: function (n) { return n; },
        connect: function (id) { if (api.log) api.log('[MQTT] connected as ' + (id || '')); return true; },
        publish: function (t, m) { if (api.log) api.log('[MQTT] ' + t + ': ' + m); return true; },
        subscribe: function () { return true; }, unsubscribe: function () { return true; },
        loop: function () { return true; }, connected: function () { return true; }, disconnect: function () {}
      };
    },
    WiFiClient: function (api) {
      return {
        connect: function (h, p) { if (api.log) api.log('[WiFiClient] connect ' + h + ':' + p); return 1; },
        stop: function () {}, connected: function () { return 1; },
        available: function () { return 0; }, read: function () { return -1; },
        print: function () { return 1; }, println: function () { return 1; }, write: function () { return 1; }, flush: function () {}
      };
    },
    WiFiServer: function () { return { begin: function () {}, available: function () { return null; } }; },
    HTTPClient: function (api) {
      return {
        begin: function () { return 1; },
        GET: function () { if (api.log) api.log('[HTTP] GET (stub -> 200)'); return 200; },
        end: function () {}, getString: function () { return ''; }
      };
    },
    IPAddress: function (api, args) {
      var a = args || [];
      if (a.length === 1 && typeof a[0] === 'string') return { toString: function () { return String(a[0]); } };
      var oct = [0, 1, 2, 3].map(function (i) { return Math.trunc(+a[i] || 0) & 255; });
      return { toString: function () { return oct.join('.'); } };
    },
    StaticJsonDocument: function () { return makeJsonDoc(); },
    DynamicJsonDocument: function () { return makeJsonDoc(); },
    JsonDocument: function () { return makeJsonDoc(); },
    decode_results: function () { return { value: 0, bits: 0, decode_type: 0, address: 0, command: 0 }; }
  };
  function buildLibGlobals(api) {
    var eepromStore = {};
    var wireBuf = [], wireAddr = 0, wireRx = [];
    var wire = {
      begin: function () {}, beginTransmission: function (a) { wireAddr = a; wireBuf = []; },
      write: function () { var n = 0; for (var i = 0; i < arguments.length; i++) { var v = arguments[i]; if (typeof v === 'string') { for (var j = 0; j < v.length; j++) { wireBuf.push(v.charCodeAt(j)); n++; } } else { wireBuf.push(Math.trunc(+v || 0) & 255); n++; } } return n; },
      endTransmission: function () { var bytes = wireBuf.slice(), addr = wireAddr; wireBuf = []; if (api.i2cWrite) return api.i2cWrite(addr, bytes); if (api.i2cSend) api.i2cSend(addr, bytes); return 0; }, // Arduino codes: 0 ok, 2 = address NACK
      requestFrom: function (addr, qty) { wireRx = []; if (!api.i2cRead) return 0; var bb = api.i2cRead(addr, qty); if (Array.isArray(bb)) for (var i2 = 0; i2 < bb.length; i2++) wireRx.push(bb[i2] & 255); return wireRx.length; }, // Array guard: librarySource dummy Proxy returns 0
      read: function () { return wireRx.length ? wireRx.shift() : -1; }, available: function () { return wireRx.length; }, peek: function () { return wireRx.length ? wireRx[0] : -1; },
      readBytes: function (buf, len) { var n2 = Math.min(len == null ? (buf ? buf.length : 0) : len, wireRx.length); for (var i3 = 0; i3 < n2; i3++) buf[i3] = wireRx.shift(); return n2; },
      onReceive: function () {}, onRequest: function () {}, setClock: function () {}, setWireTimeout: function () {}
    };
    var spi = {
      begin: function () {}, beginTransaction: function () {}, endTransaction: function () {},
      transfer: function (v) { if (Array.isArray(v)) return v.map(function (x) { return api.spiTransfer ? api.spiTransfer(x) & 255 : Math.trunc(+x || 0) & 255; }); return api.spiTransfer ? api.spiTransfer(v) & 255 : Math.trunc(+v || 0) & 255; },
      transfer16: function (v) { return api.spiTransfer16 ? api.spiTransfer16(v) : Math.trunc(+v || 0); },
      setBitOrder: function () {}, setClockDivider: function () {}, setDataMode: function () {}
    };
    var eeprom = {
      read: function (a) { var v = eepromStore[a | 0]; return v == null ? 0 : v; },
      write: function (a, v) { eepromStore[a | 0] = Math.trunc(+v) & 255; },
      update: function (a, v) { eepromStore[a | 0] = Math.trunc(+v) & 255; },
      get: function (a) { return eepromStore[a | 0] || 0; },
      put: function (a, v) { eepromStore[a | 0] = v; },
      length: function () { return 1024; }
    };
    function crgb(r, g, b) {
      if (arguments.length >= 3) return { r: Math.trunc(+r || 0), g: Math.trunc(+g || 0), b: Math.trunc(+b || 0) };
      if (typeof r === 'number') return { r: (r >> 16) & 255, g: (r >> 8) & 255, b: r & 255 };
      return { r: 0, g: 0, b: 0 };
    }
    crgb.Black = { r: 0, g: 0, b: 0 }; crgb.Red = { r: 255, g: 0, b: 0 }; crgb.Green = { r: 0, g: 255, b: 0 }; crgb.Blue = { r: 0, g: 0, b: 255 }; crgb.White = { r: 255, g: 255, b: 255 };
    var fastled = {
      _leds: [], _b: 255,
      addLeds: function (leds) { this._leds = leds || []; return this; },
      setBrightness: function (b) { this._b = Math.max(0, Math.min(255, +b || 0)); },
      show: function () { if (api.stripShow) api.stripShow((this._leds || []).map(pixColor), this._b); },
      clear: function () {}
    };
    var wifi = {
      begin: function () { return 3; }, status: function () { return 3; },
      localIP: function () { return { toString: function () { return '192.168.1.42'; } }; },
      macAddress: function () { return '24:62:AB:00:00:01'; },
      disconnect: function () { return 0; }, mode: function () { return 0; }, softAP: function () { return 1; },
      config: function () { return 1; }, setHostname: function () { return 1; }, hostname: function () { return 'esp32'; },
      RSSI: function () { return -55; }, autoReconnect: function () {}
    };
    function hidObj() {
      function lg(t) { if (api.log) api.log('[HID] ' + fmtVal(t)); }
      return {
        begin: function () {},
        print: function () { lg(Array.prototype.map.call(arguments, function (a) { return fmtVal(a); }).join('')); },
        println: function () { lg(Array.prototype.map.call(arguments, function (a) { return fmtVal(a); }).join('')); },
        write: function () { return 1; }, press: function () { return 1; }, release: function () { return 1; }, releaseAll: function () {},
        move: function () {}, click: function () {}, buttons: function () { return 0; }, isPressed: function () { return false; }
      };
    }
    var bleDevice = { init: function () { return stubObj(); }, enableDebugging: function () {} };
    function fsObj() {
      return {
        begin: function () { return true; }, init: function () { return true; },
        open: function () { return { print: function () {}, println: function () {}, write: function () { return 1; }, read: function () { return -1; }, close: function () {}, size: function () { return 0; }, available: function () { return 0; } }; },
        exists: function () { return false; }, mkdir: function () { return true; }, remove: function () { return true; }, rename: function () { return true; }
      };
    }
    function mfrc522Fn(ssP2, rstP2) { return makeMFRC522Inst(api, ssP2, rstP2); }
    mfrc522Fn.MI_OK = 0; mfrc522Fn.MI_NOTAGERR = 1; mfrc522Fn.MI_ERR = 2;
    mfrc522Fn.StatusCode = { STATUS_OK: 0, STATUS_ERROR: 1, STATUS_TIMEOUT: 2, STATUS_NO_ROOM: 3, STATUS_CRC_WRONG: 6 };
    mfrc522Fn.PICC_TypeA = { ATQA: 0 };
    mfrc522Fn.PICC_CMD = { REQA: 0x26, WAKEUP: 0x52, AUTHENT1A: 0x60, AUTHENT1B: 0x64, READ: 0x30, WRITE: 0xA0, HALT: 0x50 };
    function neoFn(n) { return makeNeoPixel(api, +n || 0); }
    neoFn.Color = function (r, g, b) { return ((Math.trunc(+r || 0) & 255) << 16) | ((Math.trunc(+g || 0) & 255) << 8) | (Math.trunc(+b || 0) & 255); };
    var tftColors = { TFT_BLACK: 0x0000, TFT_NAVY: 0x000F, TFT_DARKGREEN: 0x03E0, TFT_DARKCYAN: 0x03EF, TFT_MAROON: 0x7800, TFT_PURPLE: 0x780F, TFT_OLIVE: 0x7BE0, TFT_LIGHTGREY: 0xC618, TFT_DARKGREY: 0x7BEF, TFT_BLUE: 0x001F, TFT_GREEN: 0x07E0, TFT_CYAN: 0x07FF, TFT_RED: 0xF800, TFT_MAGENTA: 0xF81F, TFT_YELLOW: 0xFFE0, TFT_WHITE: 0xFFFF, TFT_ORANGE: 0xFD20, TFT_PINK: 0xFC18, BLACK: 0x0000, BLUE: 0x001F, RED: 0xF800, GREEN: 0x07E0, CYAN: 0x07FF, MAGENTA: 0xF81F, YELLOW: 0xFFE0, WHITE: 0xFFFF, ST77XX_BLACK: 0x0000, ST77XX_BLUE: 0x001F, ST7735_BLACK: 0x0000, ILI9341_BLACK: 0x0000, ILI9341_BLUE: 0x001F, ILI9341_RED: 0xF800, ILI9341_GREEN: 0x07E0, ILI9341_CYAN: 0x07FF, ILI9341_MAGENTA: 0xF81F, ILI9341_YELLOW: 0xFFE0, ILI9341_WHITE: 0xFFFF };
    return { Wire: wire, SPI: spi, EEPROM: eeprom, FastLED: fastled, CRGB: crgb, WiFi: wifi, Keyboard: hidObj(), Mouse: hidObj(), BLEDevice: bleDevice, SD: fsObj(), SPIFFS: fsObj(), LittleFS: fsObj(), MFRC522: mfrc522Fn, Adafruit_NeoPixel: neoFn, TFT_BLACK: tftColors.TFT_BLACK, TFT_NAVY: tftColors.TFT_NAVY, TFT_DARKGREEN: tftColors.TFT_DARKGREEN, TFT_DARKCYAN: tftColors.TFT_DARKCYAN, TFT_MAROON: tftColors.TFT_MAROON, TFT_PURPLE: tftColors.TFT_PURPLE, TFT_OLIVE: tftColors.TFT_OLIVE, TFT_LIGHTGREY: tftColors.TFT_LIGHTGREY, TFT_DARKGREY: tftColors.TFT_DARKGREY, TFT_BLUE: tftColors.TFT_BLUE, TFT_GREEN: tftColors.TFT_GREEN, TFT_CYAN: tftColors.TFT_CYAN, TFT_RED: tftColors.TFT_RED, TFT_MAGENTA: tftColors.TFT_MAGENTA, TFT_YELLOW: tftColors.TFT_YELLOW, TFT_WHITE: tftColors.TFT_WHITE, TFT_ORANGE: tftColors.TFT_ORANGE, TFT_PINK: tftColors.TFT_PINK, BLACK: 0x0000, BLUE: 0x001F, RED: 0xF800, GREEN: 0x07E0, CYAN: 0x07FF, MAGENTA: 0xF81F, YELLOW: 0xFFE0, WHITE: 0xFFFF, color565: function (r, g, b) { return ((Math.trunc(+r || 0) & 0xF8) << 8) | ((Math.trunc(+g || 0) & 0xFC) << 3) | (Math.trunc(+b || 0) >> 3); } };
  }

  /* ---- Static lint (IDE-style diagnostics): non-fatal checks over the parsed AST.
     Returns [{line, col, kind:'warn'|'error', message}] sorted by line. Parse failures
     come back as a single kind:'error' issue carrying the original line/col/code. ---- */
  function lint(source) {
    var issues = [], seenMsg = {};
    var srcLines = String(source).split('\n');
    function add(line, message, kind, fix) {
      var k = (kind || 'warn') + ':' + (line || 0) + ':' + message;
      if (seenMsg[k]) return; seenMsg[k] = 1;
      var rec = { line: line || 0, col: 0, kind: kind || 'warn', message: message };
      if (fix) rec.fix = fix;
      issues.push(rec);
    }
    // End line (1-based) of a statement starting at startLine: brace-balanced for funcs, ';' for decls.
    function endLineOf(startLine, isFunc) {
      var depth = 0, seenBrace = false;
      for (var li = startLine - 1; li < srcLines.length; li++) {
        var txt = srcLines[li].replace(/"([^"\\]|\\.)*"/g, '""').replace(/\/\/.*$/, '');
        if (isFunc) {
          for (var ci = 0; ci < txt.length; ci++) {
            if (txt[ci] === '{') { depth++; seenBrace = true; }
            else if (txt[ci] === '}') { depth--; if (seenBrace && depth === 0) return li + 1; }
          }
          if (seenBrace && depth === 0) return li + 1;
        } else if (txt.indexOf(';') !== -1) return li + 1;
      }
      return srcLines.length;
    }
    var prog;
    try { prog = parse(source); }
    catch (e) { return [{ line: e.line || 0, col: e.col || 0, kind: 'error', code: e.code || 'syntax', message: e.message }]; }
    var funcs = {}, globalDecls = [], globalByName = {}, constGlobals = {}, constNums = {};
    var calls = [], assigns = [], reads = {}, serialUseLines = [], serialBegin = false;
    var BUILTINS = {};
    ('pinMode digitalWrite digitalRead analogWrite analogRead delay delayMicroseconds millis micros map tone noTone pulseIn shiftIn shiftOut analogReadResolution analogWriteResolution attachInterrupt detachInterrupt interrupts noInterrupts yield random randomSeed min max abs constrain sq sqrt pow exp log sin cos tan asin acos atan atan2 floor ceil round String char int float boolean byte word lowByte highByte bitRead bitWrite bitSet bitClear bit micros delayMicroseconds'.split(' ')).forEach(function (b) { BUILTINS[b] = 1; });
    Object.keys(LIB_FACTORIES).forEach(function (k) { BUILTINS[k] = 1; });
    function calleeName(callNode) {
      var c = callNode.callee;
      if (c && c.kind === 'id') return c.name;
      return null;
    }
    function walk(node, ctx) {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(function (x) { walk(x, ctx); }); return; }
      if (typeof node.kind === 'string') {
        if (node.kind === 'id') reads[node.name] = 1;
        if (node.kind === 'assign') assigns.push(node);
        if (node.kind === 'call') {
          var cn = calleeName(node);
          if (cn) calls.push({ name: cn, line: node.line, args: node.args || [], inSetup: !!ctx.setup, inLoop: !!ctx.loopReach });
          if (node.callee && node.callee.kind === 'member' && node.callee.obj && node.callee.obj.kind === 'id' && node.callee.obj.name === 'Serial') {
            if (node.callee.name === 'begin') serialBegin = true;
            else serialUseLines.push(node.line);
          }
        }
      }
      for (var key in node) { if (key !== 'line' && key !== 'col') walk(node[key], ctx); }
    }
    var seenFunc = {};
    prog.body.forEach(function (s) {
      if (s.kind === 'func') {
        if (seenFunc[s.name] && !sameAst(funcs[s.name].body, s.body)) add(s.line, 'Duplicate function "' + s.name + '" — the later definition replaces the earlier one.', 'warn', { type: 'removeLines', startLine: s.line, endLine: endLineOf(s.line, true) });
        seenFunc[s.name] = 1;
        funcs[s.name] = s;
      }
    });
    prog.body.forEach(function (s) {
      var isSetup = s.kind === 'func' && s.name === 'setup';
      var isLoopFn = s.kind === 'func' && s.name === 'loop';
      walk(s, { setup: isSetup, loopReach: isLoopFn });
      if (s.kind === 'decl') {
        s.decls.forEach(function (d) {
          if (globalByName[d.name] && !sameAst(globalByName[d.name].init, d.init)) add(d.line, 'Duplicate declaration of "' + d.name + '" — the later value replaces the earlier one.', 'warn', s.decls.length === 1 ? { type: 'removeLines', startLine: d.line, endLine: endLineOf(d.line, false) } : null); /* multi-variable lines: offer explanation only, never delete siblings */
          var rec = { name: d.name, line: d.line, init: d.init, declCount: s.decls.length };
          globalDecls.push(rec); globalByName[d.name] = rec;
          if (s.wordsRaw && s.wordsRaw.indexOf('const') !== -1) constGlobals[d.name] = 1;
          if (d.init && d.init.kind === 'num' && typeof d.init.value === 'number') constNums[d.name] = d.init.value;
        });
      }
    });
    if (!funcs.loop) add(0, 'Sketch has no loop() function — nothing will run repeatedly.');
    // pinMode coverage: pins written anywhere but never pinMode(OUTPUT) in setup()
    function pinKey(arg) {
      if (!arg) return null;
      if (arg.kind === 'num') return { key: 'n:' + arg.value, label: String(arg.value) };
      if (arg.kind === 'id' && constNums[arg.name] != null) return { key: 'n:' + constNums[arg.name], label: arg.name };
      if (arg.kind === 'id') return { key: 'v:' + arg.name, label: arg.name };
      return null;
    }
    var modeKeys = {};
    calls.forEach(function (c) { if (c.name === 'pinMode' && c.inSetup && c.args[0]) { const pk = pinKey(c.args[0]); if (pk) modeKeys[pk.key] = 1; } });
    var warnedPins = {};
    calls.forEach(function (c) {
      if ((c.name === 'digitalWrite' || c.name === 'analogWrite' || c.name === 'tone') && c.args[0]) {
        const pk = pinKey(c.args[0]);
        if (pk && !modeKeys[pk.key] && !warnedPins[pk.key]) { warnedPins[pk.key] = 1; add(c.line, 'Pin ' + pk.label + ' is written but pinMode(' + pk.label + ', OUTPUT) never appears in setup().', 'warn', { type: 'pinMode', pin: pk.label }); }
      }
    });
    // delay reachable from loop() (directly or via user helpers)
    if (funcs.loop) {
      var reach = { loop: 1 }, queue = ['loop'], hasDelay = false;
      var byName = {};
      calls.forEach(function (c) { (byName[c.name] = byName[c.name] || []).push(c); });
      while (queue.length) {
        var fnName = queue.shift();
        var body = funcs[fnName] && funcs[fnName].body;
        if (!body) continue;
        (function scan(n) {
          if (!n || typeof n !== 'object') return;
          if (Array.isArray(n)) { n.forEach(scan); return; }
          if (n.kind === 'call') {
            var cn2 = calleeName(n);
            if (cn2 === 'delay' || cn2 === 'delayMicroseconds') hasDelay = true;
            if (cn2 && funcs[cn2] && !reach[cn2]) { reach[cn2] = 1; queue.push(cn2); }
          }
          for (var k2 in n) { if (k2 !== 'line' && k2 !== 'col') scan(n[k2]); }
        })(body);
      }
      if (!hasDelay) add(funcs.loop.line, 'loop() never calls delay() — it will spin as fast as possible (may hit the step budget).', 'warn', { type: 'addDelay', loopLine: funcs.loop.line });
    }
    if (serialUseLines.length && !serialBegin) add(serialUseLines[0], 'Serial is used but Serial.begin(...) never appears — call it in setup().', 'warn', { type: 'serialBegin' });
    var unknownSeen = {};
    calls.forEach(function (c) {
      if (!funcs[c.name] && !BUILTINS[c.name] && !unknownSeen[c.name]) { unknownSeen[c.name] = 1; add(c.line, 'Unknown function "' + c.name + '" — not defined in this sketch, a built-in, or a known library.'); }
    });
    globalDecls.forEach(function (g) { if (!reads[g.name]) add(g.line, 'Variable "' + g.name + '" is declared but never used.', 'warn', g.declCount === 1 ? { type: 'removeLines', startLine: g.line, endLine: endLineOf(g.line, false) } : null); });
    assigns.forEach(function (a) { if (constGlobals[a.name]) add(a.line, 'Assignment to const variable "' + a.name + '" — a real compiler rejects this.'); });
    issues.sort(function (x, y) { return (x.line - y.line) || (x.col - y.col); });
    return issues;
  }

  function createRunner(source, api) {
    var prog = null, funcs = {}, globals = null, loopGen = null, libGlobals = null, ledcMap = {};
    var steps = 0, STEP_CAP = 50000;
    var delayLeft = 0;
    var curLine = 0; /* last executed source line (execution tracing for the Studio editor) */
    var lastEnv = null; /* innermost scope of the last executed statement (debugger watch/memory snapshots) */
    var rngState = 1, callDepth = 0;
    var runnerWarnings = [], warnSeen = {}; // non-fatal check findings (duplicate decls/funcs): surfaced by Studio, never block execution
    function warn(line, msg) { var key = msg; if (warnSeen[key]) return; warnSeen[key] = 1; runnerWarnings.push({ line: line || 0, message: msg }); }
    function rng() { // mulberry32 — deterministic per runner (BG P0-3)
      rngState = (rngState + 0x6D2B79F5) >>> 0;
      var t = rngState;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    function bump(line) { if (line) curLine = line; if (++steps > STEP_CAP) throw sketchError(line || 0, 'Step budget exceeded — likely an infinite loop without delay()'); }

    /* execStmt is a generator: yields {delay:ms} */
    function* execStmt(stmt, env) {
      bump(stmt && stmt.line);
      lastEnv = env;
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
            if (d.arrInit) v = d.arrInit.map(function (e) { return coerceVal(evalExpr(e, env), stmt.type); }); // element coercion so float[] stays float-typed
            else if (d.isArr) {
              var nArr = d.arrSize ? Math.floor(+evalExpr(d.arrSize, env)) : 0;
              if (!(nArr >= 0) || nArr > 100000) throw sketchError(d.line, 'Invalid array size');
              v = new Array(nArr).fill(0);
            }
            else if (d.ctorArgs) v = instantiateLib(stmt.type, d.ctorArgs.map(function (e) { return evalExpr(e, env); }), d.line);
            else if (d.init && d.init.kind === 'call' && d.init.callee && d.init.callee.kind === 'id' && d.init.callee.name === stmt.type && LIB_FACTORIES[stmt.type]) v = instantiateLib(stmt.type, (d.init.args || []).map(function (e) { return evalExpr(e, env); }), d.line); // Type obj = Type(args) construction form
            else if (d.init) v = evalExpr(d.init, env);
            else if (!d.isArr && stmt.type && LIB_FACTORIES[stmt.type]) v = LIB_FACTORIES[stmt.type](api, []);
            else v = 0;
            v = d.isArr ? v : coerceVal(v, stmt.type);
            if (env.vars.has(d.name)) { var prevVal, sameVal = false; try { prevVal = env.vars.get(d.name); sameVal = JSON.stringify(prevVal) === JSON.stringify(v); } catch (e) {} if (!sameVal) warn(d.line, 'Duplicate declaration of "' + d.name + '" — the later value replaces the earlier one.'); }
            env.declare(d.name, v, stmt.type, stmt.wordsRaw);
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
          if (ex.kind === 'call' && ex.callee.kind === 'id' && ex.callee.name === 'delayMicroseconds') {
            var us0 = Math.max(0, +evalExpr(ex.args[0], env) || 0);
            if (us0 >= 1000) yield { delay: us0 / 1000 };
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
        return r && r.__return ? coerceVal(r.value, fn.retType) : undefined; // float f(){return 5;} stays float-typed for callers' division
      } finally { callDepth--; }
    }
    function callUserFunction(name, args, callLine) {
      return runSync(invokeGen(name, args, callLine));
    }
    function* execBlockAsGen(block, env) { return yield* execStmt(block, env); }

    // Tri-state float classifier for division typing: true=float operand, false=int operand, null=unknown (legacy heuristic)
    function exprIsFloat(node, env) {
      if (!node) return null;
      switch (node.kind) {
        case 'num': return !!node.float;
        case 'str': return false;
        case 'id': { var t = env.typeOf(node.name); if (t) return t === 'float' ? true : (t === 'int' || t === 'char' || t === 'bool') ? false : null; return (node.name === 'PI' || node.name === 'HALF_PI' || node.name === 'TWO_PI') ? true : null; }
        case 'index': return exprIsFloat(node.obj, env);
        case 'cast': return /\bfloat\b|\bdouble\b/.test(' ' + (node.words || []).join(' ') + ' ') ? true : false;
        case 'sizeofType': case 'sizeofExpr': return false;
        case 'assign': { var t2 = env.typeOf(node.name); return t2 === 'float' ? true : (t2 === 'int' || t2 === 'char' || t2 === 'bool') ? false : null; }
        case 'compound': return exprIsFloat(node.target, env);
        case 'bin': {
          if (node.op === '+' || node.op === '-' || node.op === '*' || node.op === '/') { var a = exprIsFloat(node.l, env), b = exprIsFloat(node.r, env); return a === true || b === true ? true : (a === false && b === false) ? false : null; }
          return false;
        }
        case 'unary': return node.op === '-' ? exprIsFloat(node.e, env) : false;
        case 'preinc': case 'postinc': return exprIsFloat(node.target, env);
        case 'ternary': { var a3 = exprIsFloat(node.a, env), b3 = exprIsFloat(node.b, env); return a3 === true || b3 === true ? true : (a3 === false && b3 === false) ? false : null; }
        case 'call': {
          if (node.callee.kind !== 'id') return null;
          var fn2 = funcs[node.callee.name];
          if (fn2) return fn2.retType === 'float' ? true : (fn2.retType ? false : null);
          if (node.callee.name === 'String' || node.callee.name === 'F') return false;
          if (['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'log', 'log10', 'exp', 'pow', 'sqrt', 'degrees', 'radians'].indexOf(node.callee.name) !== -1) return true;
          if (['abs', 'min', 'max', 'constrain', 'sq'].indexOf(node.callee.name) !== -1 && node.args.length) return exprIsFloat(node.args[0], env);
          return null;
        }
      }
      return null;
    }
    function applyBin(op, lv, rv, line, lNode, rNode, env) {
      switch (op) {
        case '+': return (typeof lv === 'string' || typeof rv === 'string') ? String(lv) + String(rv) : lv + rv;
        case '-': return lv - rv;
        case '*': return lv * rv;
        case '/': {
          if (rv === 0) throw sketchError(line, 'Division by zero');
          var fl = lNode ? exprIsFloat(lNode, env) : null, fr = rNode ? exprIsFloat(rNode, env) : null;
          var fd = (fl === true || fr === true) ? true : (fl === false || fr === false) ? false : !(Number.isInteger(lv) && Number.isInteger(rv));
          return fd ? lv / rv : Math.trunc(lv / rv);
        }
        case '%': if (rv === 0) throw sketchError(line, 'Division by zero'); return lv % rv;
        case '==': return lv == rv ? 1 : 0;
        case '!=': return lv != rv ? 1 : 0;
        case '<': return lv < rv ? 1 : 0;
        case '>': return lv > rv ? 1 : 0;
        case '<=': return lv <= rv ? 1 : 0;
        case '>=': return lv >= rv ? 1 : 0;
        case '|': return Math.trunc(lv) | Math.trunc(rv);
        case '^': return Math.trunc(lv) ^ Math.trunc(rv);
        case '&': return Math.trunc(lv) & Math.trunc(rv);
        case '<<': return Math.trunc(lv) << Math.trunc(rv);
        case '>>': return Math.trunc(lv) >> Math.trunc(rv);
      }
      return 0;
    }

    function evalExpr(node, env) {
      bump(node.line);
      switch (node.kind) {
        case 'num': return node.v;
        case 'str': return node.v;
        case 'id': {
          if (env.has(node.name)) return env.get(node.name);
          if (node.name === 'LED_BUILTIN' && api.ledBuiltin) return api.ledBuiltin();
          if (/^Serial/.test(node.name)) return { __serialMember: node.name }; // Serial/Serial1/Serial2/SerialUSB share the monitor queue
          if (libGlobals && libGlobals[node.name] !== undefined) return libGlobals[node.name];
          if (CONSTANTS.hasOwnProperty(node.name)) return CONSTANTS[node.name];
          throw sketchError(node.line, 'Unknown variable "' + node.name + '"');
        }
        case 'member': {
          if (node.obj.kind === 'id' && /^Serial/.test(node.obj.name)) return { __serialMember: node.name };
          var ov = evalExpr(node.obj, env);
          if (ov && (typeof ov === 'object' || typeof ov === 'function') && node.name in ov) return ov[node.name];
          throw sketchError(node.line, 'Unknown member "' + node.name + '"');
        }
        case 'index': {
          var arr = evalExpr(node.obj, env); var rawIx = evalExpr(node.index, env);
          if (Array.isArray(arr)) { var ix = Math.floor(+rawIx); if (!(ix >= 0) || ix >= arr.length) throw sketchError(node.line, 'Array index out of bounds'); return arr[ix]; }
          if (typeof arr === 'string') return arr.charCodeAt(Math.floor(+rawIx)) || 0;
          if (arr && (typeof arr === 'object' || typeof arr === 'function')) return arr[rawIx];
          throw sketchError(node.line, 'Indexing a non-array value');
        }
        case 'assign': { var v = evalExpr(node.value, env); return env.assign(node.name, v, node.line); } // stored (coerced) value, as in C++
        case 'assignIndex': {
          var a2 = evalExpr(node.obj, env); var rawIx2 = evalExpr(node.index, env); var v2 = evalExpr(node.value, env);
          if (Array.isArray(a2)) { var ix2 = Math.floor(+rawIx2); if (!(ix2 >= 0) || ix2 >= a2.length) throw sketchError(node.line, 'Array index out of bounds'); var cv2 = node.obj.kind === 'id' ? coerceVal(v2, env.typeOf(node.obj.name)) : v2; a2[ix2] = cv2; return cv2; }
          if (a2 && (typeof a2 === 'object' || typeof a2 === 'function')) { a2[rawIx2] = v2; return v2; }
          throw sketchError(node.line, 'Index assignment on non-array');
        }
        case 'compound': {
          var tgt = node.target; var rhs = evalExpr(node.value, env);
          if (tgt.kind === 'id') { var cur0 = evalExpr(tgt, env); return env.assign(tgt.name, applyBin(node.op, cur0, rhs, node.line, tgt, node.value, env), node.line); }
          if (tgt.kind === 'index') { var ao = evalExpr(tgt.obj, env); var ix0 = evalExpr(tgt.index, env); if (Array.isArray(ao)) { var ixa = Math.floor(+ix0); if (!(ixa >= 0) || ixa >= ao.length) throw sketchError(node.line, 'Array index out of bounds'); var cva = coerceVal(applyBin(node.op, ao[ixa], rhs, node.line, tgt, node.value, env), tgt.obj.kind === 'id' ? env.typeOf(tgt.obj.name) : null); ao[ixa] = cva; return cva; } if (ao && (typeof ao === 'object' || typeof ao === 'function')) { var nv0 = applyBin(node.op, ao[ix0], rhs, node.line, tgt, node.value, env); ao[ix0] = nv0; return nv0; } throw sketchError(node.line, 'Index assignment on non-array'); }
          var mo0 = evalExpr(tgt.obj, env); if (!(mo0 && (typeof mo0 === 'object' || typeof mo0 === 'function'))) throw sketchError(node.line, 'Member assignment on a non-object'); var nv1 = applyBin(node.op, mo0[tgt.name], rhs, node.line, tgt, node.value, env); mo0[tgt.name] = nv1; return nv1;
        }
        case 'preinc': case 'postinc': {
          var cur = evalExpr(node.target, env); var nv = cur + (node.op === '++' ? 1 : -1);
          assignTarget(node.target, nv, env);
          return node.kind === 'preinc' ? nv : cur;
        }
        case 'unary': { var u = evalExpr(node.e, env); return node.op === '-' ? -u : node.op === '~' ? ~Math.trunc(+u || 0) : (truthy(u) ? 0 : 1); }
        case 'cast': return castValue(evalExpr(node.e, env), node.words);
        case 'sizeofType': return node.stars > 0 ? 2 : sizeOfWords(node.words); // AVR pointer size 2
        case 'sizeofExpr': return sizeOfNode(node.e, env);
        case 'addrOf': return evalExpr(node.e, env);
        case 'deref': { var dv = evalExpr(node.e, env); return Array.isArray(dv) ? dv[0] : dv; }
        case 'assignMember': { var mo = evalExpr(node.obj, env); var mv2 = evalExpr(node.value, env); if (mo && (typeof mo === 'object' || typeof mo === 'function')) { try { mo[node.name] = mv2; } catch (e) { throw sketchError(node.line, '"' + node.name + '" is read-only'); } return mv2; } throw sketchError(node.line, 'Member assignment on a non-object'); }
        case 'newObj': return instantiateLib(node.name, node.args.map(function (a) { return evalExpr(a, env); }), node.line);
        case 'ternary': return truthy(evalExpr(node.cond, env)) ? evalExpr(node.a, env) : evalExpr(node.b, env);
        case 'bin': {
          if (node.op === '&&') { var l0 = evalExpr(node.l, env); return truthy(l0) ? (truthy(evalExpr(node.r, env)) ? 1 : 0) : 0; }
          if (node.op === '||') { var l1 = evalExpr(node.l, env); return truthy(l1) ? 1 : (truthy(evalExpr(node.r, env)) ? 1 : 0); }
          var lv = evalExpr(node.l, env), rv = evalExpr(node.r, env);
          return applyBin(node.op, lv, rv, node.line, node.l, node.r, env);
        }
        case 'call': return evalCall(node, env);
      }
      throw sketchError(node.line || 0, 'Unsupported expression');
    }
    function assignTarget(target, v, env) {
      if (target.kind === 'id') env.assign(target.name, v, target.line);
      else if (target.kind === 'index') { var a = evalExpr(target.obj, env); var ai = Math.floor(+evalExpr(target.index, env)); if (Array.isArray(a) && (!(ai >= 0) || ai >= a.length)) throw sketchError(target.line || 0, 'Array index out of bounds'); a[ai] = target.obj.kind === 'id' ? coerceVal(v, env.typeOf(target.obj.name)) : v; }
      else if (target.kind === 'member') { var mo2 = evalExpr(target.obj, env); if (mo2 && (typeof mo2 === 'object' || typeof mo2 === 'function')) { mo2[target.name] = v; return; } throw sketchError(target.line || 0, 'Member assignment on a non-object'); }
      else throw sketchError(target.line || 0, 'Invalid assignment target');
    }
    /* Casts + sizeof + String() support (AVR sizes: char/byte 1, int/short 2, long/float/double 4, ptr 2) */
    function castValue(v, words) {
      var w = ' ' + (words || []).join(' ') + ' ';
      if (/\bString\b/.test(w)) return arduinoString(v);
      if (/\bfloat\b|\bdouble\b/.test(w)) return typeof v === 'number' ? v : (parseFloat(v) || 0);
      if (typeof v !== 'number') { if (typeof v === 'string' && v.length) v = v.charCodeAt(0); else v = +v || 0; }
      var t = Math.trunc(v);
      if (/\bbool\b|\bboolean\b/.test(w)) return t ? 1 : 0;
      if (/\bbyte\b|\buint8_t\b/.test(w) || (/\bunsigned\b/.test(w) && /\bchar\b/.test(w))) return t & 255;
      if (/\bchar\b/.test(w)) return (t << 24) >> 24; // AVR signed char
      if (/\bint8_t\b/.test(w)) return ((t + 128) & 255) - 128;
      if (/\buint16_t\b/.test(w) || (/\bunsigned\b/.test(w) && /\bshort\b/.test(w))) return t & 65535;
      if (/\bint16_t\b/.test(w) || /\bshort\b/.test(w)) return ((t + 32768) & 65535) - 32768;
      if (/\buint32_t\b/.test(w) || (/\bunsigned\b/.test(w) && /\blong\b/.test(w))) return t >>> 0;
      return t; // int/long/int32_t/size_t: truncate (JS-safe range)
    }
    function sizeOfWords(words) {
      var w = ' ' + (words || []).join(' ') + ' ';
      if (/\bfloat\b|\bdouble\b/.test(w)) return 4; // AVR: double == float
      if (/\bString\b/.test(w)) return 6;
      if (/\bbyte\b|\buint8_t\b|\bbool\b|\bboolean\b|\bchar\b/.test(w)) return 1;
      if (/\buint16_t\b|\bint16_t\b|\bshort\b|\bsize_t\b/.test(w)) return 2;
      if (/\buint32_t\b|\bint32_t\b|\blong\b/.test(w)) return 4;
      return 2; // int and word combos (unsigned int, signed long handled above)
    }
    function sizeOfTypeName(t) { return t === 'float' ? 4 : t === 'char' || t === 'bool' ? 1 : t === 'string' ? 6 : 2; }
    function sizeOfNode(n, env) {
      if (!n) return 2;
      if (n.kind === 'id') {
        var raw = env.typeRawOf ? env.typeRawOf(n.name) : null;
        var es = raw ? sizeOfWords(raw) : sizeOfTypeName(env.typeOf ? env.typeOf(n.name) : null);
        var val = env.has(n.name) ? env.get(n.name) : undefined;
        return Array.isArray(val) ? es * val.length : es;
      }
      if (n.kind === 'index') { var on2 = n.obj; if (on2.kind === 'id') { var raw2 = env.typeRawOf ? env.typeRawOf(on2.name) : null; return raw2 ? sizeOfWords(raw2) : sizeOfTypeName(env.typeOf ? env.typeOf(on2.name) : null); } return sizeOfNode(on2, env); }
      if (n.kind === 'cast') return n.stars > 0 ? 2 : sizeOfWords(n.words);
      if (n.kind === 'num') return n.char ? 1 : n.float ? 4 : 2;
      if (n.kind === 'str') return n.v.length + 1;
      if (n.kind === 'sizeofType' || n.kind === 'sizeofExpr') return 2;
      var fl3 = exprIsFloat(n, env); return fl3 === true ? 4 : 2;
    }
    function arduinoString(v) {
      if (v == null) return '';
      if (typeof v === 'string') return v;
      if (typeof v === 'number') { if (!isFinite(v)) return String(v); return Number.isInteger(v) ? String(Math.trunc(v)) : v.toFixed(2); }
      return String(v);
    }
    function isCharNode(n, env) {
      if (!n) return false;
      if (n.kind === 'num') return !!n.char;
      if (n.kind === 'id') return !!(env.typeOf && env.typeOf(n.name) === 'char');
      if (n.kind === 'cast') return /\bchar\b/.test(' ' + (n.words || []).join(' ') + ' ');
      return false;
    }
    function evalStringCall(node, env) {
      if (!node.args.length) return '';
      var a0 = node.args[0], v = evalExpr(a0, env);
      if (node.args.length >= 2) {
        var base2 = Math.trunc(+evalExpr(node.args[1], env) || 0);
        if (typeof v === 'number' && (exprIsFloat(a0, env) === true || !Number.isInteger(v)) && base2 >= 0 && base2 <= 6) return (+v).toFixed(base2); // String(float, digits)
        if (base2 === 2 || base2 === 8 || base2 === 10 || base2 === 16) return fmtVal(v, { base: base2 }); // String(value, HEX/BIN/OCT/DEC)
      }
      if (typeof v === 'number' && isCharNode(a0, env)) return String.fromCharCode(Math.trunc(v) & 255);
      return arduinoString(v);
    }
    function stringMethod(s, name, margs, line) {
      switch (name) {
        case 'length': return s.length;
        case 'charAt': { var ci = Math.trunc(+margs[0] || 0); return ci >= 0 && ci < s.length ? s.charAt(ci) : ''; }
        case 'substring': { var sa = Math.max(0, Math.trunc(+margs[0] || 0)); var sb = margs.length >= 2 ? Math.max(0, Math.trunc(+margs[1])) : s.length; return s.substring(Math.min(sa, sb), Math.max(sa, sb)); }
        case 'indexOf': return s.indexOf(margs[0] != null ? String(margs[0]) : '');
        case 'lastIndexOf': return s.lastIndexOf(margs[0] != null ? String(margs[0]) : '');
        case 'startsWith': return s.indexOf(margs[0] != null ? String(margs[0]) : '') === 0 ? 1 : 0;
        case 'endsWith': { var ew = margs[0] != null ? String(margs[0]) : ''; return ew === '' || s.slice(-ew.length) === ew ? 1 : 0; }
        case 'toInt': { var mm2 = s.match(/^\s*-?\d+/); return mm2 ? parseInt(mm2[0], 10) : 0; }
        case 'toFloat': { var mf2 = s.match(/^\s*-?\d*\.?\d+/); return mf2 ? parseFloat(mf2[0]) : 0; }
        case 'concat': return s + margs.map(function (x) { return x == null ? '' : String(x); }).join('');
        case 'equals': return s === (margs[0] != null ? String(margs[0]) : '') ? 1 : 0;
        case 'toLowerCase': return s.toLowerCase();
        case 'toUpperCase': return s.toUpperCase();
      }
      throw sketchError(line, 'Unknown method "' + name + '" on String');
    }
    function evalCall(node, env) {
      var callee = node.callee;
      // Serial.print / println / begin (Serial1/Serial2/SerialUSB share the same monitor + input queue)
      if (callee.kind === 'member' && callee.obj.kind === 'id' && /^Serial/.test(callee.obj.name)) {
        if (['begin', 'print', 'println', 'write', 'read', 'available', 'flush', 'setTimeout', 'peek', 'readString', 'readStringUntil', 'parseInt', 'parseFloat', 'find', 'readBytes', 'readBytesUntil'].indexOf(callee.name) === -1) throw sketchError(node.line, 'Serial.' + callee.name + ' is not supported in the simulator (use print/println/begin/write)');
        var sargs = node.args.map(function (a) { return evalExpr(a, env); });
        if (callee.name === 'begin') { api.log('[Serial ' + fmtVal(sargs[0]) + ' baud]', true); return 0; }
        if (callee.name === 'write') { var wtxt = sargs.map(function (a) { return typeof a === 'number' ? String.fromCharCode(Math.trunc(a) & 255) : String(a); }).join(''); api.log(wtxt); return wtxt.length; }
        if (callee.name === 'read') return api.serialRead ? api.serialRead() : -1;
        if (callee.name === 'available') return api.serialAvailable ? api.serialAvailable() : 0;
        if (callee.name === 'peek') return api.serialPeek ? api.serialPeek() : -1;
        if (callee.name === 'flush') { if (api.serialFlush) api.serialFlush(); return 0; }
        if (callee.name === 'setTimeout') return 0;
        if (callee.name === 'readString' || callee.name === 'readStringUntil') { var delim = callee.name === 'readStringUntil' ? String(sargs[0] || '') : ''; var sout = ''; var ch2; while (api.serialRead && (ch2 = api.serialRead()) >= 0) { var cch = String.fromCharCode(ch2); if (delim && cch === delim.charAt(0)) break; sout += cch; } return sout; }
        if (callee.name === 'parseInt' || callee.name === 'parseFloat') { var sin = ''; var ch3; while (api.serialRead && (ch3 = api.serialRead()) >= 0) sin += String.fromCharCode(ch3); var m2 = sin.match(/-?\d+(\.\d+)?/); return m2 ? (callee.name === 'parseInt' ? Math.trunc(parseFloat(m2[0])) : parseFloat(m2[0])) : 0; }
        if (callee.name === 'find') { var tgt = String(sargs[0] || ''); var hay = ''; var ch4; while (api.serialRead && (ch4 = api.serialRead()) >= 0) { hay += String.fromCharCode(ch4); if (tgt && hay.indexOf(tgt) !== -1) return true; } return tgt === ''; }
        if (callee.name === 'readBytes' || callee.name === 'readBytesUntil') { var buf = callee.name === 'readBytesUntil' ? sargs[1] : sargs[0]; var lim = Math.max(0, Math.trunc(+(callee.name === 'readBytesUntil' ? sargs[2] : sargs[1]) || 0)); var cnt = 0; var ch5; var delimB = callee.name === 'readBytesUntil' ? Math.trunc(+sargs[0] || 0) : -1; /* Arduino arg order: readBytesUntil(terminator, buffer, length) */ while (cnt < lim && api.serialRead && (ch5 = api.serialRead()) >= 0) { if (delimB >= 0 && ch5 === delimB) break; if (buf && typeof buf === 'object') buf[cnt] = ch5; cnt++; } return cnt; }
        var arg0 = node.args[0];
        var char0 = isCharNode(arg0, env);
        var baseArg = sargs.length >= 2 ? sargs[1] : null;
        var txt;
        if (typeof sargs[0] === 'number' && (exprIsFloat(arg0, env) === true || !Number.isInteger(sargs[0])) && baseArg != null && baseArg >= 0 && baseArg <= 6) txt = sargs[0].toFixed(baseArg); // float + digits (real Arduino semantics; whole floats included)
        else if (baseArg != null && (baseArg === 2 || baseArg === 8 || baseArg === 10 || baseArg === 16)) txt = fmtVal(sargs[0], { base: baseArg, char: char0 });
        else txt = sargs.map(function (a, i2) { return (i2 === 0 && char0) ? fmtVal(a, { char: true }) : fmtVal(a); }).join('');
        if (callee.name === 'println') txt += '\n';
        api.log(txt, callee.name === 'println');
        return 0;
      }
      if (callee.kind === 'member') {
        var mov = evalExpr(callee.obj, env);
        var margs = node.args.map(function (a) { return evalExpr(a, env); });
        if (mov && (typeof mov === 'object' || typeof mov === 'function') && typeof mov[callee.name] === 'function') return mov[callee.name].apply(mov, margs);
        if (typeof mov === 'string') return stringMethod(mov, callee.name, margs, node.line);
        throw sketchError(node.line, 'Unknown method "' + callee.name + '" on object');
      }
      if (callee.kind !== 'id') throw sketchError(node.line, 'Only named functions can be called');
      var name = callee.name;
      if (name === 'attachInterrupt' || name === 'detachInterrupt') return 0; // inert in-sim; handler NAME arg must never be evaluated as a variable
      if (name === 'String') return evalStringCall(node, env); // before arg eval: needs arg node for float/char static typing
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
        case 'tone': api.tone && api.tone(args[0], args[1], args[2]); return 0;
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
        case 'delayMicroseconds': return 0;
        case 'F': return args[0] != null ? String(args[0]) : ''; // F() flash-string macro: identity in-sim
        case 'yield': return 0;
        case 'analogReference': return 0;
        case 'attachInterrupt': case 'detachInterrupt': case 'interrupts': case 'noInterrupts': return 0;
        case 'digitalPinToInterrupt': return args[0] === 2 ? 0 : args[0] === 3 ? 1 : args[0] === 18 ? 4 : args[0] === 19 ? 5 : args[0] === 20 ? 2 : args[0] === 21 ? 3 : -1;
        case 'degrees': return +args[0] * 180 / Math.PI;
        case 'radians': return +args[0] * Math.PI / 180;
        case 'sin': return Math.sin(+args[0]);
        case 'cos': return Math.cos(+args[0]);
        case 'tan': return Math.tan(+args[0]);
        case 'asin': return Math.asin(+args[0]);
        case 'acos': return Math.acos(+args[0]);
        case 'atan': return Math.atan(+args[0]);
        case 'atan2': return Math.atan2(+args[0], +args[1]);
        case 'log': return Math.log(+args[0]);
        case 'exp': return Math.exp(+args[0]);
        case 'log10': return Math.log10(+args[0]);
        case 'ledcSetup': return 0;
        case 'ledcAttachPin': ledcMap[+args[1]] = +args[0]; return 0;
        case 'ledcAttach': ledcMap[+args[0]] = +args[0]; return 1;
        case 'ledcWrite': { var lp2 = Object.prototype.hasOwnProperty.call(ledcMap, args[0]) ? ledcMap[args[0]] : +args[0]; if (api.setPwm) api.setPwm(lp2, Math.max(0, Math.min(255, Math.round(+args[1] || 0)))); return 0; }
        case 'ledcWriteTone': if (+args[1] > 0) { api.tone && api.tone(args[0], args[1]); } else { api.noTone && api.noTone(args[0]); } return 0;
        case 'ledcDetach': case 'ledcDetachPin': return 0;
        case 'analogWriteResolution': case 'analogReadResolution': return 0;
        case 'dacWrite': if (api.setPwm) api.setPwm(args[0], args[1]); return 0;
        case 'touchRead': return 25;
        case 'pulseInLong': return api.pulseIn ? api.pulseIn(args[0], args[1], args[2]) : 0;
        case 'gpio_put': if (api.setDigital) api.setDigital(args[0], args[1] ? 1 : 0); return 0;
        case 'gpio_get': return api.digitalRead ? api.digitalRead(args[0]) : 0;
        case 'gpio_init': case 'gpio_set_function': case 'gpio_pull_up': case 'gpio_pull_down': case 'gpio_disable_pulls': return 0;
        case 'gpio_set_dir': if (api.pinMode) api.pinMode(args[0], +args[1] === 1 ? 1 : 0); return 0;
        case 'shiftOut': { var soVal = Math.trunc(+args[3] || 0); var lastBit = (+args[2] === 0) ? ((soVal >> 7) & 1) : (soVal & 1); if (api.setDigital) api.setDigital(args[0], lastBit); if (api.setDigital) api.setDigital(args[1], 0); return 0; }
        case 'shiftIn': return (api.digitalRead && api.digitalRead(args[0])) ? 255 : 0;
        case 'lowByte': return Math.trunc(+args[0]) & 255;
        case 'highByte': return (Math.trunc(+args[0]) >> 8) & 255;
        case 'bitRead': return (Math.trunc(+args[0]) >> Math.trunc(+args[1])) & 1;
        case 'bitWrite': return (+args[2] ? Math.trunc(+args[0]) | (1 << Math.trunc(+args[1])) : Math.trunc(+args[0]) & ~(1 << Math.trunc(+args[1])));
        case 'bitSet': return Math.trunc(+args[0]) | (1 << Math.trunc(+args[1]));
        case 'bitClear': return Math.trunc(+args[0]) & ~(1 << Math.trunc(+args[1]));
        case 'bit': return 1 << Math.trunc(+args[0]);
        case 'sq': return (+args[0]) * (+args[0]);
        case 'ceil': return Math.ceil(+args[0]);
        case 'floor': return Math.floor(+args[0]);
        case 'serializeJson': { var jdoc = args[0] || {}; var jtxt; try { jtxt = JSON.stringify(jdoc); } catch (e) { jtxt = '{}'; } if (args[1] && args[1].__serialMember) api.log(jtxt, true); return jtxt.length; }
        case 'deserializeJson': { try { var parsed = JSON.parse(String(args[1] == null ? '' : args[1])); var tgt = args[0] || {}; Object.keys(tgt).forEach(function (k) { delete tgt[k]; }); Object.keys(parsed).forEach(function (k) { tgt[k] = parsed[k]; }); } catch (e) { return 1; } return 0; }
      }
      if (funcs[name]) return callUserFunction(name, args, node.line);
      throw sketchError(node.line, 'Unknown function "' + name + '" (built-ins: pinMode, digitalWrite, analogWrite, digitalRead, analogRead, delay, millis, Serial.print/println, map, tone, pulseIn, dhtTemperature, dhtHumidity)');
    }

    var CONSTANTS = { HIGH: 1, LOW: 0, INPUT: 0, OUTPUT: 1, INPUT_PULLUP: 2, INPUT_PULLDOWN: 3, CHANGE: 1, RISING: 2, FALLING: 3, LED_BUILTIN: 13, A0: 14, A1: 15, A2: 16, A3: 17, A4: 18, A5: 19, A6: 20, A7: 21, A8: 22, A9: 23, A10: 24, A11: 25, A12: 26, A13: 27, A14: 28, A15: 29, SDA: 18, SCL: 19, SS: 10, MOSI: 11, MISO: 12, SCK: 13, PI: Math.PI, HALF_PI: Math.PI / 2, TWO_PI: 2 * Math.PI, WL_CONNECTED: 3, WL_IDLE_STATUS: 0, WL_CONNECT_FAILED: 4, WL_DISCONNECTED: 6, WIFI_STA: 1, WIFI_AP: 2, WIFI_OFF: 0, DEC: 10, BIN: 2, OCT: 8, HEX: 16, LSBFIRST: 0, MSBFIRST: 1, NEO_RGB: 6, NEO_GRB: 82, NEO_BGR: 34, NEO_KHZ800: 2, NEO_KHZ400: 1, DHT11: 0, DHT22: 1, true: 1, false: 0 };

    function instantiateLib(name, args, line) {
      if (LIB_FACTORIES[name]) return LIB_FACTORIES[name](api, args || []);
      if (name && name.indexOf('U8G2') === 0) return makeU8g2(api);
      if (name === 'String') return args && args[0] != null ? arduinoString(args[0]) : '';
      void line;
      return stubObj();
    }
    function compile() {
      prog = parse(source);
      funcs = {}; globals = new Env(null);
      runnerWarnings = []; warnSeen = {};
      ledcMap = {};
      libGlobals = buildLibGlobals(api);
      Object.keys(libGlobals).forEach(function (k) { globals.declare(k, libGlobals[k]); });
      prog.body.forEach(function (s) {
        if (s.kind !== 'func') return;
        if (funcs[s.name]) { if (!sameAst(funcs[s.name].body, s.body)) warn(s.line, 'Duplicate function "' + s.name + '" — the later definition replaces the earlier one.'); }
        funcs[s.name] = s;
      });
      // execute top-level statements (globals init), function bodies stay unexecuted (BZ-8: never silently drop)
      prog.body.forEach(function (s) {
        if (s.kind !== 'func') runSync(execStmt(s, globals));
      });
      return { functions: Object.keys(funcs), warnings: runnerWarnings.slice() };
    }
    function begin() {
      steps = 0; delayLeft = 0; curLine = 0;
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
    /* Flat snapshot of every variable visible at the last executed statement: primitives plus
       truncated arrays. Objects/functions (library handles) are skipped so the debugger stays light. */
    function snapshotVars() {
      var out = {};
      var chain = [];
      var e = lastEnv;
      while (e) { chain.push(e); e = e.parent; }
      for (var i = chain.length - 1; i >= 0; i--) {
        chain[i].vars.forEach(function (v, k) {
          var t = typeof v;
          if (v == null || t === 'number' || t === 'string' || t === 'boolean') out[k] = v;
          else if (Array.isArray(v)) out[k] = v.slice(0, 64);
        });
      }
      return out;
    }
    return { compile: compile, begin: begin, tick: tick, currentLine: function () { return curLine; }, funcNames: function () { return Object.keys(funcs); }, warnings: function () { return runnerWarnings.slice(); }, vars: snapshotVars };
  }

  /* Library source viewer (batch 38): Ctrl+click a library/type/global in the editor to see the
     exact in-app implementation that executes the sketch's calls, plus its method surface. */
  var LIBRARY_INFO = {
    Servo: { header: 'Servo.h', desc: 'Positional servo control. attach(pin) binds a PWM output; write(deg) drives the horn to 0–180°.' },
    Stepper: { header: 'Stepper.h', desc: 'Stepper motor driver. step(n) rotates by n steps; setSpeed sets the rate.' },
    LiquidCrystal: { header: 'LiquidCrystal.h', desc: 'HD44780 character LCD (parallel wiring). Printed text appears on the LCD in the scene.' },
    LiquidCrystal_I2C: { header: 'LiquidCrystal_I2C.h', desc: 'HD44780 LCD over a PCF8574 I2C backpack. init/begin, setCursor and print work as on hardware.' },
    Adafruit_SSD1306: { header: 'Adafruit_SSD1306.h', desc: 'SSD1306 OLED graphics display. print/setCursor text renders onto the OLED in the scene.' },
    Adafruit_ILI9341: { header: 'Adafruit_ILI9341.h', desc: 'ILI9341 320×240 SPI TFT. fillScreen/fillRect/drawRect/lines/circles/text render onto the module glass in the scene.' },
    Adafruit_ST7789_TFT: { header: 'Adafruit_ST7789.h', desc: 'ST7789 SPI TFT (240×240). Graphics calls render onto the module glass in the scene.' },
    Adafruit_ST7735: { header: 'Adafruit_ST7735.h', desc: 'ST7735 1.8in SPI TFT (128×160). Graphics calls render onto the module glass in the scene.' },
    TFT_eSPI: { header: 'TFT_eSPI.h', desc: 'TFT_eSPI graphics (320×240 default). fillScreen/drawRect/drawString render onto the wired TFT in the scene.' },
    TFT_GC9A01: { header: 'TFT_GC9A01.h', desc: 'GC9A01 round 240×240 TFT. Graphics calls render inside the round glass in the scene.' },
    TM1637Display: { header: 'TM1637Display.h', desc: 'TM1637 4-digit 7-segment driver. showNumberDec/displayByte/setBrightness light the module digits in the scene.' },
    LedControl: { header: 'LedControl.h', desc: 'MAX7219 LED driver (7-seg digits + 8×8 matrix). setDigit/setChar/setLed render on the wired module in the scene.' },
    Adafruit_BME280: { header: 'Adafruit_BME280.h', desc: 'BME280/BMP280 environmental sensor over the I2C bus model: begin() checks chip ID, readTemperature/Pressure/Humidity apply the datasheet compensation to live registers.' },
    Adafruit_BMP280: { header: 'Adafruit_BMP280.h', desc: 'BMP280 pressure sensor over the I2C bus model (chip ID 0x58 check, temperature/pressure compensation).' },
    Adafruit_MCP23017: { header: 'Adafruit_MCP23017.h', desc: 'MCP23017 16-bit IO expander over the I2C bus model: pinMode/digitalWrite/digitalRead drive the register file.' },
    Adafruit_PWMServoDriver: { header: 'Adafruit_PWMServoDriver.h', desc: 'PCA9685 16-channel PWM over the I2C bus model: begin/setPWMFreq/setPWM program MODE1, PRESCALE and LEDn registers.' },
    U8G2: { header: 'U8g2lib.h', desc: 'U8g2 monochrome OLED library. drawStr/print render onto the OLED in the scene.' },
    DHT: { header: 'DHT.h', desc: 'DHT11/DHT22 temperature + humidity. readTemperature/readHumidity return the scene sensor values.' },
    Wire: { header: 'Wire.h', desc: 'I2C master. beginTransmission/write/endTransmission route bytes to scene I2C devices.' },
    SPI: { header: 'SPI.h', desc: 'SPI master. transfer() echoes the outgoing byte (loopback model).' },
    EEPROM: { header: 'EEPROM.h', desc: 'Emulated EEPROM storage (in-memory; resets with the scene).' },
    SoftwareSerial: { header: 'SoftwareSerial.h', desc: 'Software UART on any pins. Output appears in the Serial monitor.' },
    OneWire: { header: 'OneWire.h', desc: '1-Wire protocol stub (reset acknowledged, reads return idle bus).' },
    DallasTemperature: { header: 'DallasTemperature.h', desc: 'DS18B20 thermometer. getTempC returns the scene temperature.' },
    IRrecv: { header: 'IRremote.h', desc: 'IR receiver stub — no carrier signal in the scene, decode() stays false.' },
    IRsend: { header: 'IRremote.h', desc: 'IR transmitter. Sends are logged to the Serial monitor.' },
    MFRC522: { header: 'MFRC522.h', desc: 'RFID reader stub — no card is present in the scene.' },
    Adafruit_NeoPixel: { header: 'Adafruit_NeoPixel.h', desc: 'WS2812 addressable LEDs. setPixelColor + show() light the strip in the scene.' },
    FastLED: { header: 'FastLED.h', desc: 'WS2812/SK6812 driver. addLeds(CRGB array) + show() light the strip in the scene.' },
    CRGB: { header: 'FastLED.h', desc: 'RGB colour value for FastLED (r/g/b fields and named constants).' },
    WiFi: { header: 'WiFi.h', desc: 'ESP8266/ESP32 WiFi stub — reports connected with a demo IP (no real network).' },
    WiFiClient: { header: 'WiFiClient.h', desc: 'TCP client stub — connect() succeeds virtually and logs to Serial.' },
    WiFiServer: { header: 'WiFiServer.h', desc: 'TCP server stub — begin() is inert in the scene.' },
    HTTPClient: { header: 'HTTPClient.h', desc: 'HTTP client stub — GET() returns 200 and logs to Serial.' },
    IPAddress: { header: 'IPAddress.h', desc: 'IPv4 address value (dotted-quad constructor or from WiFi.localIP()).' },
    PubSubClient: { header: 'PubSubClient.h', desc: 'MQTT client stub — publish/subscribe are logged to the Serial monitor.' },
    StaticJsonDocument: { header: 'ArduinoJson.h', desc: 'ArduinoJson document. serializeJson(doc, Serial) prints real JSON to the monitor.' },
    Keyboard: { header: 'Keyboard.h', desc: 'USB HID keyboard stub (Leonardo-class). Keystrokes are logged.' },
    Mouse: { header: 'Mouse.h', desc: 'USB HID mouse stub. Moves/clicks are logged.' },
    BLEDevice: { header: 'BLEDevice.h', desc: 'BLE central stub (ESP32) — calls are inert in the scene.' },
    SD: { header: 'SD.h', desc: 'SD card stub — open() returns an inert file handle.' },
    Serial: { header: 'HardwareSerial', desc: 'Hardware UART to the Serial monitor (core built-in, shown for reference).' }
  };
  var LIBRARY_NAMES = Object.keys(LIB_FACTORIES).concat(['U8G2', 'Wire', 'SPI', 'EEPROM', 'FastLED', 'CRGB', 'WiFi', 'Keyboard', 'Mouse', 'BLEDevice', 'SD', 'SPIFFS', 'LittleFS', 'Serial', 'DynamicJsonDocument', 'JsonDocument']).filter(function (n, i, a) { return a.indexOf(n) === i; }); // dedupe: factories+extras overlapped (FastLED/IRremote/JsonDocument showed twice in the viewer tree)
  /* Display-only pretty-printer for librarySource(): factory.toString() is minified one-liners.
     String/comment-aware brace indenter (never executed — source shown in the IDE viewer only). */
  function beautifyJs(src) {
    var out = '', indent = 0, i = 0, n = src.length, paren = 0, braceStack = [];
    function nl() { out += '\n' + new Array(indent + 1).join('  '); }
    while (i < n) {
      var c = src[i];
      if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') { out += src[i]; i++; } continue; }
      if (c === '/' && src[i + 1] === '*') { var end = src.indexOf('*/', i + 2); end = end < 0 ? n : end + 2; out += src.slice(i, end); i = end; continue; }
      if (c === '"' || c === "'" || c === '`') {
        var q = c; out += c; i++;
        while (i < n) { var s = src[i]; out += s; i++; if (s === '\\') { if (i < n) { out += src[i]; i++; } continue; } if (s === q) break; if (q !== '`' && s === '\n') break; }
        continue;
      }
      if (c === '(' || c === '[') { paren++; out += c; i++; continue; }
      if (c === ')' || c === ']') { paren = Math.max(0, paren - 1); out += c; i++; continue; }
      if (c === '{') { braceStack.push(1); indent++; out += c; i++; nl(); continue; }
      if (c === '}') { indent = Math.max(0, indent - 1); braceStack.pop(); var lm = out.match(/\n[ \t]*$/); if (lm) out = out.slice(0, out.length - (lm[0].length - 1)) + new Array(indent + 1).join('  '); else if (/[^\n \t][ \t]*$/.test(out)) out = out.replace(/[ \t]+$/, ''); out += c; i++; if (src[i] === ';' || src[i] === ',' || src[i] === ')') { out += src[i]; i++; nl(); } else nl(); continue; }
      if (c === ';' && paren === 0) { out += c; i++; nl(); continue; }
      if (c === ' ' || c === '\t' || c === '\n' || c === '\r') { // collapse runs of whitespace outside strings
        var j = i; while (j < n && (src[j] === ' ' || src[j] === '\t' || src[j] === '\n' || src[j] === '\r')) j++;
        if (out && !out.endsWith('\n') && !out.endsWith(' ')) out += ' ';
        i = j; continue;
      }
      out += c; i++;
    }
    return out.replace(/\n{3,}/g, '\n\n').trim();
  }
  function librarySource(rawName) {
    if (!rawName) return null;
    var name = String(rawName).replace(/\.h$/, '');
    var factory = LIB_FACTORIES[name] || null;
    if (!factory && name.indexOf('U8G2') === 0) factory = function (api) { return makeU8g2(api); };
    var dummyApi = new Proxy({}, { get: function (t, p) { return function () { return 0; }; } });
    var globals = null;
    try { globals = buildLibGlobals(dummyApi); } catch (e) { globals = null; }
    var isGlobal = !!(globals && name in globals);
    if (!factory && !isGlobal) return null;
    var inst = null;
    try { inst = factory ? factory(dummyApi, []) : globals[name]; } catch (e) { inst = null; }
    var methods = [];
    if (inst) { try { methods = Object.keys(inst).filter(function (k) { return typeof inst[k] === 'function'; }).sort(); } catch (e) { methods = []; } }
    var info = LIBRARY_INFO[name] || (name.indexOf('U8G2') === 0 ? LIBRARY_INFO.U8G2 : null) || {};
    return {
      name: name, header: info.header || (name + '.h'), desc: info.desc || '',
      kind: isGlobal && !factory ? 'global' : 'library', methods: methods,
      source: beautifyJs(isGlobal && !factory ? buildLibGlobals.toString() : factory.toString())
    };
  }

  /* Multifile sketch support: inline project-local `#include "name.h"` (quoted only; <angle>
     stays a library). Cycle-safe (a file already on the include stack is skipped once with a
     comment, matching #pragma once semantics closely enough for constants/helpers), depth-capped.
     Returns { code, missing:[names] } so the Studio can report a missing project file precisely
     instead of a cryptic parse error downstream. */
  function resolveIncludes(source, files, mainName) {
    var missing = [];
    var seen = {};
    function inline(src, stack, depth) {
      if (depth > 8) return src;
      return String(src || '').replace(/^[ \t]*#\s*include\s+"([^"]+)"[ \t]*\r?\n?/gm, function (m, name) {
        var content = files && (files[name] != null ? files[name] : (name === mainName ? mainName : undefined));
        if (content == null && files) content = files[name];
        if (content == null) { if (missing.indexOf(name) === -1) missing.push(name); return '/* missing project file: ' + name + ' */\n'; }
        if (stack.indexOf(name) !== -1) { if (!seen[name]) { seen[name] = 1; } return '/* include cycle skipped: ' + name + ' */\n'; }
        return inline(content, stack.concat([name]), depth + 1);
      });
    }
    return { code: inline(source, mainName ? [mainName] : [], 0), missing: missing };
  }
  function combinedSource(mainName, files) {
    var main = (files && files[mainName]) || '';
    return resolveIncludes(main, files, mainName);
  }

  return { tokenize: tokenize, parse: parse, createRunner: createRunner, lint: lint, fmtVal: fmtVal, librarySource: librarySource, LIBRARY_NAMES: LIBRARY_NAMES, resolveIncludes: resolveIncludes, combinedSource: combinedSource };
});
