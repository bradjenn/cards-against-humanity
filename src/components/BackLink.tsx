import { Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { ModeButton } from "@/components/ModeButton";

/** The row at the top of every page that isn't home or a round. */
export function BackLink() {
  return (
    <div className="flex items-center justify-between">
      <Link to="/" className="btn btn-ghost -ml-3 gap-1 px-2">
        <ChevronLeft size={22} />
        Home
      </Link>
      <ModeButton className="-mr-2" />
    </div>
  );
}
