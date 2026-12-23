import { Link } from "@tanstack/react-router";

export function ErrorNote({ children }: { children: string | null }) {
  if (!children) return null;
  return (
    <p
      role="alert"
      className="rounded-lg bg-sticker px-3 py-2 font-bold text-white"
    >
      {children}
    </p>
  );
}

export function Loading({ children }: { children: string }) {
  return (
    <div className="grid min-h-dvh place-items-center p-8 text-lg font-bold">
      <p className="flex items-center gap-3">
        <span className="loading loading-spinner" />
        {children}
      </p>
    </div>
  );
}

export function NotFound({ children }: { children: string }) {
  return (
    <div className="grid min-h-dvh place-items-center p-8 text-center">
      <div className="space-y-4">
        <h1 className="text-3xl font-black">{children}</h1>
        <p>Check the link, or ask whoever sent it for a new one.</p>
        <Link to="/" className="btn btn-primary">
          Back to home
        </Link>
      </div>
    </div>
  );
}
