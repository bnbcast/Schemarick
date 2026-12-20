/* Ambient React type shim (avoids requiring network installs of @types/react). */
declare module 'react' {
  export type ReactNode =
    | string
    | number
    | boolean
    | null
    | undefined
    | ReactElement
    | Iterable<ReactNode>;

  export interface ReactElement<P = any, T = any> {
    type: T;
    props: P;
    key: string | number | null;
  }

  export interface ErrorInfo {
    componentStack?: string | null;
  }

  export type CSSProperties = Record<string, string | number | undefined>;
  export type DependencyList = ReadonlyArray<unknown>;
  export type Dispatch<A> = (value: A) => void;
  export type SetStateAction<S> = S | ((prevState: S) => S);
  export type MutableRefObject<T> = { current: T };
  export type RefObject<T> = { readonly current: T | null };
  export type ComponentType<P = Record<string, unknown>> =
    | ((props: P) => ReactNode)
    | (new (props: P) => Component<P>);

  export class Component<P = {}, S = {}> {
    props: Readonly<P>;
    state: Readonly<S>;
    constructor(props: P);
    setState(partial: Partial<S> | ((prevState: Readonly<S>, props: Readonly<P>) => Partial<S> | null)): void;
    render(): ReactNode;
  }

  export function useState<S>(initialState: S | (() => S)): [S, Dispatch<SetStateAction<S>>];
  export function useState<S = undefined>(): [S | undefined, Dispatch<SetStateAction<S | undefined>>];
  export function useEffect(effect: () => void | (() => void), deps?: DependencyList): void;
  export function useLayoutEffect(effect: () => void | (() => void), deps?: DependencyList): void;
  export function useMemo<T>(factory: () => T, deps: DependencyList): T;
  export function useDeferredValue<T>(value: T): T;
  export function useCallback<T extends (...args: any[]) => any>(callback: T, deps: DependencyList): T;
  export function useRef<T>(initialValue: T): MutableRefObject<T>;
  export function useRef<T>(initialValue: T | null): RefObject<T>;
  export function useRef<T = undefined>(): MutableRefObject<T | undefined>;
  export function memo<P>(component: ComponentType<P>): ComponentType<P>;
  export function lazy<T extends ComponentType<any>>(factory: () => Promise<{ default: T }>): T;
  export function Suspense(props: { fallback?: ReactNode; children?: ReactNode }): ReactElement;
  export function StrictMode(props: { children?: ReactNode }): ReactElement;
  export const Fragment: (props: { children?: ReactNode }) => ReactElement;

  const React: {
    Component: typeof Component;
    Fragment: typeof Fragment;
    StrictMode: typeof StrictMode;
    memo: typeof memo;
    lazy: typeof lazy;
    Suspense: typeof Suspense;
    useState: typeof useState;
    useEffect: typeof useEffect;
    useLayoutEffect: typeof useLayoutEffect;
    useMemo: typeof useMemo;
    useCallback: typeof useCallback;
    useRef: typeof useRef;
    createElement: (...args: any[]) => ReactElement;
  };
  export default React;
}

declare module 'react-dom/client' {
  import type { ReactNode } from 'react';
  export interface Root {
    render(children: ReactNode): void;
    unmount(): void;
  }
  export function createRoot(container: Element | DocumentFragment): Root;
}

declare module 'react/jsx-runtime' {
  import type { ReactElement } from 'react';
  export const Fragment: unique symbol;
  export function jsx(type: any, props: any, key?: any): ReactElement;
  /* jsxs is the automatic JSX runtime entry for elements with multiple children.
     TypeScript resolves it from this declaration while checking JSX, so it is
     referenced implicitly by the compiler rather than imported by name. */
  export function jsxs(type: any, props: any, key?: any): ReactElement;
  export namespace JSX {
    type Element = ReactElement;
    interface IntrinsicAttributes {
      key?: string | number | null;
    }
    interface IntrinsicElements {
      [elemName: string]: any;
    }
    interface ElementAttributesProperty {
      props: {};
    }
    interface ElementChildrenAttribute {
      children: {};
    }
  }
}

declare global {
  namespace JSX {
    type Element = import('react').ReactElement;
    interface IntrinsicElements {
      [elemName: string]: any;
    }
    interface ElementAttributesProperty {
      props: {};
    }
    interface ElementChildrenAttribute {
      children: {};
    }
  }
}
