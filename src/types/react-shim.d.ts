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

  /* Minimal synthetic-event surface, mirroring @types/react's exported names.
     Generic parameters follow @types/react: <T> is the element type, and the
     native event is available as `nativeEvent`. */
  export interface BaseSyntheticEvent<E = Event, C = Element, T = Element> {
    nativeEvent: E;
    currentTarget: C & EventTarget;
    target: T & EventTarget;
    bubbles: boolean;
    cancelable: boolean;
    defaultPrevented: boolean;
    eventPhase: number;
    isTrusted: boolean;
    preventDefault(): void;
    isDefaultPrevented(): boolean;
    stopPropagation(): void;
    isPropagationStopped(): boolean;
    persist(): void;
    timeStamp: number;
    type: string;
  }
  export type SyntheticEvent<T = Element, E = Event> = BaseSyntheticEvent<E, T, T>;
  export interface ChangeEvent<T = Element> extends BaseSyntheticEvent<Event, T, T> {}
  export interface FormEvent<T = Element> extends BaseSyntheticEvent<Event, T, T> {}
  export interface UIEvent<T = Element, E = globalThis.UIEvent> extends BaseSyntheticEvent<E, T, T> {}
  export interface MouseEvent<T = Element, E = globalThis.MouseEvent> extends BaseSyntheticEvent<E, T, T> {
    altKey: boolean;
    button: number;
    buttons: number;
    clientX: number;
    clientY: number;
    ctrlKey: boolean;
    metaKey: boolean;
    movementX: number;
    movementY: number;
    pageX: number;
    pageY: number;
    relatedTarget: EventTarget | null;
    screenX: number;
    screenY: number;
    shiftKey: boolean;
  }
  export interface PointerEvent<T = Element, E = globalThis.PointerEvent> extends MouseEvent<T, E> {
    height: number;
    isPrimary: boolean;
    pointerId: number;
    pointerType: string;
    pressure: number;
    width: number;
  }
  export interface KeyboardEvent<T = Element> extends BaseSyntheticEvent<globalThis.KeyboardEvent, T, T> {
    altKey: boolean;
    charCode: number;
    code: string;
    ctrlKey: boolean;
    key: string;
    keyCode: number;
    metaKey: boolean;
    repeat: boolean;
    shiftKey: boolean;
  }
  export interface DragEvent<T = Element> extends MouseEvent<T, globalThis.DragEvent> {
    dataTransfer: DataTransfer;
  }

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
  export function memo<P>(component: ComponentType<P>, areEqual?: (prev: P, next: P) => boolean): ComponentType<P>;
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

declare module 'react-dom' {
  import type { ReactNode, ReactElement } from 'react';
  export function createPortal(children: ReactNode, container: Element | DocumentFragment, key?: string | null): ReactElement;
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
