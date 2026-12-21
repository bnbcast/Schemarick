import reactHooks from 'eslint-plugin-react-hooks';
import babelParser from '@babel/eslint-parser';
import { noParamMutation } from './scripts/eslint-rules/no-param-mutation.mjs';
import { switchExhaustiveness } from './scripts/eslint-rules/switch-exhaustiveness.mjs';
import { noFloatingPromises } from './scripts/eslint-rules/no-floating-promises.mjs';
import { noMisusedPromises } from './scripts/eslint-rules/no-misused-promises.mjs';

/** Parser options shared by the TS/TSX blocks (Babel parses TS syntax without needing the TS API). */
function babelOptions(jsx) {
  return {
    requireConfigFile: false,
    babelOptions: {
      presets: ['@babel/preset-typescript'],
      parserOpts: jsx ? { plugins: ['jsx'] } : {}
    }
  };
}

const localRules = {
  rules: {
    'no-param-mutation': noParamMutation,
    'switch-exhaustiveness': switchExhaustiveness,
    /* 0063: local promise-safety equivalents of @typescript-eslint's
     * no-floating-promises / no-misused-promises (TS 7 cannot back its parser). */
    'no-floating-promises': noFloatingPromises,
    'no-misused-promises': noMisusedPromises
  }
};

export default [
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'legacy/**',
      'public/**',
      'src/core/**',
      'src/sketch.js',
      'src/studio-sim.js',
      'src/hardware-art.ts'
    ]
  },
  {
    files: ['src/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: {
        ecmaFeatures: { jsx: true }
      },
      globals: {
        window: 'readonly',
        document: 'readonly',
        navigator: 'readonly',
        location: 'readonly',
        history: 'readonly',
        localStorage: 'readonly',
        sessionStorage: 'readonly',
        console: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        requestAnimationFrame: 'readonly',
        cancelAnimationFrame: 'readonly',
        requestIdleCallback: 'readonly',
        cancelIdleCallback: 'readonly',
        fetch: 'readonly',
        URL: 'readonly',
        Blob: 'readonly',
        Image: 'readonly',
        HTMLElement: 'readonly',
        Element: 'readonly',
        Node: 'readonly',
        Event: 'readonly',
        PopStateEvent: 'readonly',
        MouseEvent: 'readonly',
        KeyboardEvent: 'readonly',
        CustomEvent: 'readonly',
        ResizeObserver: 'readonly',
        IntersectionObserver: 'readonly',
        MutationObserver: 'readonly',
        matchMedia: 'readonly',
        getComputedStyle: 'readonly',
        devicePixelRatio: 'readonly',
        DOMParser: 'readonly',
        XMLSerializer: 'readonly',
        performance: 'readonly',
        alert: 'readonly',
        confirm: 'readonly',
        prompt: 'readonly',
        atob: 'readonly',
        btoa: 'readonly',
        TextEncoder: 'readonly',
        TextDecoder: 'readonly',
        AbortController: 'readonly',
        URLSearchParams: 'readonly',
        Response: 'readonly',
        CompressionStream: 'readonly',
        DecompressionStream: 'readonly',
        DOMPoint: 'readonly',
        queueMicrotask: 'readonly',
        WebAssembly: 'readonly',
        globalThis: 'readonly'
      }
    },
    plugins: {
      'react-hooks': reactHooks
    },
    rules: {
      'no-undef': 'error',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'no-unused-vars': ['warn', { varsIgnorePattern: '^(React|[A-Z_])', argsIgnorePattern: '^_', caughtErrors: 'none' }],
      'no-debugger': 'error',
      'no-duplicate-case': 'error',
      'no-dupe-keys': 'error',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-unreachable': 'warn',
      'eqeqeq': ['off']
    }
  },
  {
    /* TypeScript sources: parsed with Babel (the project's TypeScript 7 is the
     * native compiler and cannot back @typescript-eslint, whose parser needs
     * the TS <= 6 JS API). */
    files: ['src/**/*.ts'],
    languageOptions: {
      parser: babelParser,
      parserOptions: babelOptions(false)
    },
    plugins: {
      'react-hooks': reactHooks,
      'schemarick': localRules
    },
    rules: {
      /* 0065: raw console.log is banned in production modules; warning/error
       * paths keep console.warn/error so failures are never swallowed. */
      'no-console': ['error', { allow: ['warn', 'error'] }],
      /* Hooks also live in plain .ts helper modules (custom hooks). */
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      /* 0063: unhandled async failures (floating promises, promises in conditions/callbacks). */
      'schemarick/no-floating-promises': 'error',
      'schemarick/no-misused-promises': 'error'
    }
  },
  {
    /* 0059: switches over discriminated unions must end in assertNever. Scoped
     * to the pure kernel modules that are fully converted; extending it to the
     * UI shell is tracked as remaining work. */
    files: [
      'src/studio/sim-*.ts',
      'src/studio/pcb-geometry-*.ts',
      'src/studio/wire-tools.ts',
      'src/studio/export-gerber.ts',
      'src/studio/perf-utils.ts'
    ],
    plugins: {
      'schemarick': localRules
    },
    rules: {
      'schemarick/switch-exhaustiveness': 'error'
    }
  },
  {
    /* 0077: simulation kernels and geometry helpers must stay pure: no hidden
     * mutation of arguments. Scoped to the numeric/kernel modules so UI code
     * that intentionally mutates event objects or refs is unaffected. */
    files: [
      'src/studio/sim-*.ts',
      'src/studio/pcb-geometry-*.ts',
      'src/studio/pcb-route-engine.ts',
      'src/studio/numeric.ts'
    ],
    plugins: {
      'schemarick': localRules
    },
    rules: {
      'schemarick/no-param-mutation': 'error'
    }
  },
  {
    files: ['src/**/*.tsx'],
    languageOptions: {
      parser: babelParser,
      parserOptions: babelOptions(true)
    },
    plugins: {
      'react-hooks': reactHooks,
      'schemarick': localRules
    },
    rules: {
      /* 0062: missing hook dependencies are an error in every .tsx file. */
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      'no-console': ['error', { allow: ['warn', 'error'] }],
      /* 0063: unhandled async failures (floating promises, promises in conditions/callbacks). */
      'schemarick/no-floating-promises': 'error',
      'schemarick/no-misused-promises': 'error'
    }
  }
];
