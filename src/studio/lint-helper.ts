/* Pure lint diagnostic explanations & one-click source fixes for the Studio Code IDE. */
import type { LintIssue } from '../types/schemarick.d.ts';

export interface IssueExplanation {
  text: string;
  fixLabel?: string;
}

export function explainIssue(iss: LintIssue): IssueExplanation {
  const m = iss.message || '';
  let mm: RegExpExecArray | null;
  if ((mm = /pinMode\(([^,)]+),/.exec(m))) {
    return {
      text: 'Pin ' + mm[1] + ' is written (digitalWrite/analogWrite) but never set as an output, so it stays an input and nothing appears on it. Add pinMode(' + mm[1] + ', OUTPUT); in setup() — the Fix button does exactly that.',
      fixLabel: 'Add pinMode(' + mm[1] + ', OUTPUT)'
    };
  }
  if (/Serial\.begin/.test(m)) {
    return {
      text: 'You use Serial.print/println, but the port was never started. Serial stays silent until Serial.begin(baud) runs in setup() — 9600 is the usual default.',
      fixLabel: 'Add Serial.begin(9600)'
    };
  }
  if (/never calls delay/.test(m)) {
    return {
      text: 'Without delay(), loop() reruns as fast as possible — the board effectively does nothing else and can hit the simulator step budget. A short delay(100) at the end of loop() is the usual fix.',
      fixLabel: 'Add delay(100) to loop()'
    };
  }
  if ((mm = /Duplicate function "([^"]+)"/.exec(m))) {
    return {
      text: '"' + mm[1] + '" is defined twice (often from pasting the sketch twice). Only the later definition runs, so edits to the first copy appear to do nothing. Remove one copy — Fix deletes the later definition.',
      fixLabel: 'Remove duplicate ' + mm[1] + '()'
    };
  }
  if ((mm = /Duplicate declaration of "([^"]+)"/.exec(m))) {
    return {
      text: '"' + mm[1] + '" is declared twice. The later value silently replaces the earlier one. Remove one declaration — Fix deletes the later line.',
      fixLabel: 'Remove duplicate declaration'
    };
  }
  if ((mm = /Variable "([^"]+)" is declared but never used/.exec(m))) {
    return {
      text: '"' + mm[1] + '" is created but never read anywhere. Harmless, but usually leftover code — removing it keeps things tidy.',
      fixLabel: 'Remove declaration'
    };
  }
  if ((mm = /Assignment to const variable "([^"]+)"/.exec(m))) {
    return {
      text: '"' + mm[1] + '" was declared const, so a real compiler rejects assigning to it. Drop the const if it must change, or remove the assignment.'
    };
  }
  if ((mm = /Unknown function "([^"]+)"/.exec(m))) {
    return {
      text: mm[1] + '() is not defined in this sketch, isn’t a built-in, and isn’t a known library — check the spelling, or add the missing #include for its library.'
    };
  }
  if (/no loop\(\)/.test(m)) {
    return {
      text: 'Arduino sketches need a loop() function — setup() runs once, loop() runs forever. Add an empty loop() to get started.'
    };
  }
  if (iss.kind === 'error') {
    return {
      text: 'Syntax error — the code can’t be parsed here, so it won’t run yet. Fix this line (see the caret in the terminal frame), then press Sketch again.'
    };
  }
  return { text: m };
}

export interface FixResult {
  code: string;
  toast: string;
}

/** Pure sketch source fixer (returns `null` when no automatic fix applies). */
export function computeLintFix(code: string, iss: LintIssue): FixResult | null {
  const f = iss.fix;
  if (!f) return null;
  const lines = code.split('\n');
  const findFuncLine = (name: string): number => {
    const re = new RegExp('^\\s*(?:void|int|float|double|bool|char|byte|long|String|uint8_t|uint16_t|uint32_t|size_t|auto)\\s+' + name + '\\s*\\(');
    for (let i = 0; i < lines.length; i++) if (re.test(lines[i])) return i;
    return -1;
  };
  const braceEndLine = (startIdx: number): number => {
    let depth = 0;
    let seen = false;
    for (let i = startIdx; i < lines.length; i++) {
      const txt = lines[i].replace(/"([^"\\]|\\.)*"/g, '""').replace(/\/\/.*$/, '');
      for (const ch of txt) {
        if (ch === '{') { depth++; seen = true; }
        else if (ch === '}') { depth--; if (seen && depth === 0) return i; }
      }
      if (seen && depth === 0) return i;
    }
    return lines.length - 1;
  };

  if (f.type === 'pinMode' || f.type === 'serialBegin') {
    const stmt = f.type === 'pinMode' ? 'pinMode(' + f.pin + ', OUTPUT);' : 'Serial.begin(9600);';
    const si = findFuncLine('setup');
    if (si >= 0) {
      let oi = si;
      while (oi < lines.length && !lines[oi].includes('{')) oi++;
      const ob = lines[oi].indexOf('{');
      const cl2 = lines[oi].lastIndexOf('}');
      if (cl2 > ob) lines[oi] = lines[oi].slice(0, cl2) + ' ' + stmt + ' ' + lines[oi].slice(cl2);
      else lines.splice(oi + 1, 0, '  ' + stmt);
    } else {
      lines.push('', 'void setup() {', '  ' + stmt, '}');
    }
    return { code: lines.join('\n'), toast: 'Fix applied: added ' + stmt + (si >= 0 ? ' to setup().' : ' in a new setup().') };
  }

  if (f.type === 'addDelay') {
    const li = findFuncLine('loop');
    if (li < 0) return { code, toast: 'loop() not found.' };
    const endIdx = braceEndLine(li);
    if (endIdx === li) {
      const pos = lines[li].lastIndexOf('}');
      if (pos > 0) lines[li] = lines[li].slice(0, pos) + ' delay(100); ' + lines[li].slice(pos);
      else lines.splice(endIdx, 0, '  delay(100);');
    } else {
      lines.splice(endIdx, 0, '  delay(100);');
    }
    return { code: lines.join('\n'), toast: 'Fix applied: delay(100) added at end of loop().' };
  }

  if (f.type === 'removeLines' && f.startLine != null && f.endLine != null) {
    const endLn = Math.max(f.startLine, Math.min(lines.length, f.endLine));
    lines.splice(f.startLine - 1, endLn - f.startLine + 1);
    return { code: lines.join('\n'), toast: 'Fix applied: removed lines ' + f.startLine + '–' + endLn + '.' };
  }

  return null;
}
