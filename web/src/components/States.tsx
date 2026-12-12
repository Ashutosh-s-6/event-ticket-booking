import type { ReactNode } from "react";

export function PageState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <section className="page-state">
      <span className="state-mark" aria-hidden="true">✦</span>
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {action}
    </section>
  );
}

export function Loading({ label }: { label: string }) {
  return <div className="loading-state" role="status"><span className="spinner" aria-hidden="true" />{label}</div>;
}

export function LoadError({ message, retry }: { message: string; retry: () => void }) {
  return (
    <PageState title="Something went wrong" action={<button className="button button--secondary" onClick={retry}>Try again</button>}>
      <span role="alert">{message}</span>
    </PageState>
  );
}
