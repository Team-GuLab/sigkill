import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type { GameScene } from "@/game3d/game-scene";
import type { ArenaState } from "@/game3d/types";
import { useGameId, useGamePhase, useGamePlayers } from "@/store/game-store";
import { useUser } from "@/store/user-store";
import Choices from "./choices";
import PlayerField from "./player-field";

const STAGE_BY_PHASE = {
  IDLE: "WAITING",
  LOADING: "WAITING",
  WAITING_QUIZ: "WAITING",
  QUIZ_ACTIVE: "ANSWERING",
  QUIZ_RESULT: "RESULT",
  GAME_OVER: "FINISHED",
} as const;

/** 게임 스토어 상태를 3D 경기장 상태로 변환 */
const useArenaState = (selectedChoiceNumber: number | null): ArenaState => {
  const phase = useGamePhase();
  const gameId = useGameId();
  const players = useGamePlayers();
  const myUserId = useUser()?.userId;

  return useMemo(() => {
    const quiz = "quiz" in phase ? phase.quiz : null;
    const isResult = phase.status === "QUIZ_RESULT";

    return {
      stage: STAGE_BY_PHASE[phase.status],
      // 한 게임에서는 한 가지 함정만. 게임 ID로 정해 모두가 같은 연출을 본다
      trap: (gameId ?? 0) % 2 === 0 ? "HAMMER" : "SPIKE",
      choices: quiz?.choices ?? [],
      correctChoiceNumber: isResult ? phase.answer.correctChoiceNumber : null,
      actors: players.map(({ userId, nickname, status }) => {
        const isMe = userId === myUserId;
        const result = isResult
          ? phase.playerResults.find(p => p.userId === userId)
          : undefined;

        let choiceNumber: number | null | undefined = null;
        if (phase.status === "QUIZ_ACTIVE") {
          choiceNumber = phase.choiceSubmits[userId] ?? null;
          if (isMe) choiceNumber = selectedChoiceNumber ?? choiceNumber;
        } else if (isResult) {
          choiceNumber = undefined;
        }

        return {
          userId,
          nickname,
          isMe,
          isAlive: (result?.status ?? status) === "ALIVE",
          choiceNumber,
        };
      }),
    };
  }, [phase, gameId, players, myUserId, selectedChoiceNumber]);
};

interface ArenaStageProps {
  selectedChoiceNumber: number | null;
  isLocked: boolean;
  onSelect: (choiceNumber: number) => void;
}

/**
 * 플레이어들이 선지 구역으로 이동하는 3D 경기장
 * - 3D 키캡을 직접 눌러 선택한다
 * - WebGL을 쓸 수 없으면 기존 2D 화면과 선지 버튼으로 대체
 */
export default function ArenaStage({
  selectedChoiceNumber,
  isLocked,
  onSelect,
}: ArenaStageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<GameScene | null>(null);
  const [isUnsupported, setIsUnsupported] = useState(false);
  const arenaState = useArenaState(selectedChoiceNumber);
  const handleZoneClick = useEffectEvent(onSelect);

  useEffect(() => {
    let isUnmounted = false;
    let created: GameScene | undefined;

    // three.js는 게임 화면에서만 필요하므로 별도 청크로 지연 로딩
    import("@/game3d/game-scene")
      .then(({ GameScene }) => {
        if (isUnmounted || !containerRef.current) return;
        created = new GameScene(containerRef.current, zone =>
          handleZoneClick(zone),
        );
        setScene(created);
      })
      .catch(error => {
        console.error("3D 경기장을 불러오지 못해 2D로 표시합니다.", error);
        setIsUnsupported(true);
      });

    return () => {
      isUnmounted = true;
      created?.dispose();
    };
  }, []);

  useEffect(() => {
    scene?.sync(arenaState);
  }, [scene, arenaState]);

  const choices = (
    <Choices
      selectedChoiceNumber={selectedChoiceNumber}
      isLocked={isLocked}
      onSelect={onSelect}
    />
  );

  if (isUnsupported) {
    return (
      <div className="mx-auto flex h-full max-w-xl flex-col px-4 pb-2">
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <PlayerField />
        </div>
        <div className="grid auto-rows-fr grid-cols-2 gap-2">{choices}</div>
      </div>
    );
  }

  return (
    <>
      <div ref={containerRef} className="absolute inset-0" />
      {arenaState.stage === "WAITING" && (
        <p className="pointer-events-none absolute inset-x-0 top-4 text-center text-sm font-medium text-slate-600">
          문제가 나오면 정답 키캡을 눌러 이동하세요!
        </p>
      )}
      {/* 캔버스를 쓸 수 없는 키보드·스크린리더 사용자용 */}
      <div className="sr-only">{choices}</div>
    </>
  );
}
