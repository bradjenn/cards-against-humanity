import { Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";

export function BackLink() {
  return (
    <Link to="/" className="btn btn-ghost -ml-3 gap-1 px-2">
      <ChevronLeft size={22} />
      Home
    </Link>
  );
}
