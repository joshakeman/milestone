"use client";
import { createContext, useContext, type ComponentProps } from "react";

// True in the read-only demo, where buttons that save are shown disabled.
// The database refuses the writes either way; this just says so up front.
const DemoContext = createContext(false);

export function DemoProvider({
  demo,
  children,
}: {
  demo: boolean;
  children: React.ReactNode;
}) {
  return <DemoContext value={demo}>{children}</DemoContext>;
}

export function useDemo() {
  return useContext(DemoContext);
}

export const DEMO_HINT = "Read-only in the demo";

// A button that changes data.
export function WriteButton({
  disabled,
  title,
  ...props
}: ComponentProps<"button">) {
  const demo = useDemo();
  return (
    <button
      {...props}
      disabled={demo || disabled}
      title={demo ? DEMO_HINT : title}
    />
  );
}
