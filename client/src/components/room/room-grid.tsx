import { Children, type ReactNode } from "react";

/** 방이 놓이는 자리. 넓은 화면에서는 세 칸씩 가운데로 모은다 */
export default function RoomGrid({ children }: { children: ReactNode }) {
  return (
    <ul className="wide:justify-center -mx-1.5 flex flex-wrap">
      {Children.map(children, child => (
        <li className="wide:w-1/3 w-1/2 p-1.5">{child}</li>
      ))}
    </ul>
  );
}
