import { X } from "lucide-react";
import { AnimatePresence, motion, useDragControls } from "motion/react";
import { type ReactNode, useEffect, useId, useRef } from "react";

const SLIDE = { type: "spring", stiffness: 420, damping: 40 } as const;

/** A sheet from the bottom of the screen. Swipe its top down to dismiss it.
    On a desktop it stops in the middle, like any other dialog. */
export function Sheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const drag = useDragControls();
  const titleId = useId();
  const offscreen = window.matchMedia("(width >= 64rem)").matches
    ? "100dvh"
    : "100%";

  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-transparent text-white backdrop:bg-transparent"
      onCancel={(event) => {
        // Let it slide away first. The exit animation closes the dialog.
        event.preventDefault();
        onClose();
      }}
    >
      <AnimatePresence onExitComplete={() => dialog.current?.close()}>
        {open && (
          <motion.button
            key="backdrop"
            type="button"
            tabIndex={-1}
            aria-label="Close"
            className="absolute inset-0 bg-black/60"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
        )}
        {open && (
          <motion.div
            key="panel"
            className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[90dvh] max-w-lg flex-col rounded-t-3xl bg-surface lg:inset-y-0 lg:my-auto lg:h-fit lg:rounded-3xl"
            initial={{ y: offscreen }}
            animate={{ y: 0 }}
            exit={{ y: offscreen }}
            transition={SLIDE}
            drag="y"
            dragListener={false}
            dragControls={drag}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 1 }}
            onDragEnd={(_, { offset, velocity }) => {
              if (offset.y > 110 || velocity.y > 500) onClose();
            }}
          >
            <div
              className="relative shrink-0 cursor-grab touch-none px-5 pt-2.5 pb-3 lg:pt-5"
              onPointerDown={(event) => drag.start(event)}
            >
              <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-white/30 lg:hidden" />
              <h2 id={titleId} className="text-2xl font-bold">
                {title}
              </h2>
              <button
                type="button"
                aria-label="Close"
                className="btn btn-ghost btn-square absolute top-3 right-3 hidden lg:grid"
                onPointerDown={(event) => event.stopPropagation()}
                onClick={onClose}
              >
                <X size={20} />
              </button>
            </div>
            <div className="space-y-5 overflow-y-auto overscroll-contain px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </dialog>
  );
}
