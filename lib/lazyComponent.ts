import React, { Suspense, lazy, type ComponentType, type LazyExoticComponent } from 'react';

type LazyModule<T extends ComponentType<any>> = { default: T } | T;

function resolveComponent<T extends ComponentType<any>>(loaded: LazyModule<T>): T | string {
  // Jest string mocks (for example jest.mock('./ScanScreen', () => 'ScanScreen')) resolve to a host name.
  if (typeof loaded === 'function' || typeof loaded === 'string') return loaded as T;
  if (loaded && typeof loaded === 'object') {
    const module = loaded as { default?: unknown; __esModule?: boolean };
    const inner = module.default;
    if (typeof inner === 'function' || typeof inner === 'string') return inner as T;
    if (inner && typeof inner === 'object') {
      const nested = inner as { default?: unknown; $$typeof?: unknown };
      if (typeof nested.default === 'function' || typeof nested.default === 'string') return nested.default as T;
      if (nested.$$typeof) return inner as T;
    }
    if ((loaded as { $$typeof?: unknown }).$$typeof) return loaded as unknown as T;
  }
  throw new Error('Lazy component module did not contain a component export');
}

/**
 * Normalizes Metro and Jest dynamic-import shapes for React.lazy.
 * The module starts loading as soon as the lazy component is declared, and once it
 * has loaded the component renders synchronously, so later mounts do not suspend.
 */
export function lazyComponent<T extends ComponentType<any>>(
  load: () => Promise<LazyModule<T>>,
): LazyExoticComponent<T> {
  let loaded: T | string | undefined;
  let failure: unknown;
  let failed = false;
  const promise = Promise.resolve()
    .then(load)
    .then((mod) => {
      loaded = resolveComponent(mod);
    })
    .catch((error) => {
      failed = true;
      failure = error;
    });

  const Lazy = lazy(() =>
    promise.then(() => {
      if (failed) throw failure;
      return { default: loaded as T };
    }),
  );

  const Wrapper = React.forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    if (loaded !== undefined) {
      return React.createElement(loaded as React.ElementType, ref ? { ...props, ref } : props);
    }
    return React.createElement(
      Suspense,
      { fallback: null },
      React.createElement(Lazy as unknown as React.ElementType, ref ? { ...props, ref } : props),
    );
  });
  Wrapper.displayName = 'LazyComponent';
  return Wrapper as unknown as LazyExoticComponent<T>;
}
