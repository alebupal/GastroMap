import React, { Suspense, lazy, type ComponentType } from "react";

export default function dynamic<P extends object>(
  loader: () => Promise<{ default: ComponentType<P> } | ComponentType<P>>,
  _options?: { ssr?: boolean; loading?: () => React.ReactNode }
): ComponentType<P> {
  const LazyComp = lazy(async () => {
    const mod = await loader();
    if (typeof mod === "function") {
      return { default: mod };
    }
    if (mod && "default" in mod && typeof mod.default === "function") {
      return { default: mod.default };
    }
    return { default: (() => null) as unknown as ComponentType<P> };
  });

  return function DynamicWrapper(props: P) {
    return (
      <Suspense fallback={null}>
        <LazyComp {...props} />
      </Suspense>
    );
  };
}
