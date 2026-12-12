import type { Category } from "../types";

type ArtworkKind = Category | "HERO";
const tiles: Record<ArtworkKind, number> = {
  CONCERT: 0, CONFERENCE: 1, SPORTS: 2, THEATRE: 3, OTHER: 4, HERO: 5,
};

export function Artwork({ category, className = "" }: { category: ArtworkKind; className?: string }) {
  return (
    <div className={`artwork artwork--${tiles[category]} ${className}`} aria-hidden="true">
      <img src="/images/events-atlas.png" alt="" draggable="false" />
    </div>
  );
}
