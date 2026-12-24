import RoomTray from "./room-tray";
import RoomGrid from "./room-grid";

export function RoomsSkeleton({ count = 6 }: { count?: number }) {
  return (
    <RoomGrid>
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="flex animate-pulse flex-col items-center gap-2 pb-2 opacity-60"
        >
          <RoomTray playerCount={0} />
          <div className="bg-muted h-4 w-28 rounded-full" />
          <div className="bg-muted h-3 w-20 rounded-full" />
        </div>
      ))}
    </RoomGrid>
  );
}
