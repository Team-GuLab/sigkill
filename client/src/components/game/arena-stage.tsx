import {
  type ReactNode,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
} from "react";
import { useArena } from "@/app/provider/arena-provider";
import ArenaFrame from "@/components/arena/arena-frame";
import { pickTrap } from "@/game3d/traps/pick-trap";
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
      trap: pickTrap(gameId ?? 0, quiz?.currentQuizIndex ?? 0),
      quizDuration: quiz ? quiz.endTime - quiz.startTime : 0,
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
  /** 경기장 위에 겹쳐 보여줄 내용 */
  children: ReactNode;
}

/**
 * 플레이어들이 선지 구역으로 이동하는 3D 경기장
 * - 3D 키캡을 직접 눌러 선택한다
 * - 3D를 불러오는 동안이나 WebGL을 쓸 수 없을 때는 2D 화면과 선지 버튼으로 대체
 */
export default function ArenaStage({
  selectedChoiceNumber,
  isLocked,
  onSelect,
  children,
}: ArenaStageProps) {
  const { scene } = useArena();
  const arenaState = useArenaState(selectedChoiceNumber);
  const handleZoneClick = useEffectEvent(onSelect);
  // 3D가 문제 도중에 준비돼도 남은 시간이 맞도록 문제를 받은 시각을 기억한다
  const quizReceivedAtRef = useRef(0);

  useEffect(() => {
    if (!scene) return;
    scene.setZoneClickHandler(zone => handleZoneClick(zone));
    return () => scene.setZoneClickHandler(null);
  }, [scene]);

  useEffect(() => {
    if (arenaState.stage === "ANSWERING")
      quizReceivedAtRef.current = Date.now();
  }, [arenaState.stage]);

  useEffect(() => {
    scene?.sync(arenaState, quizReceivedAtRef.current);
  }, [scene, arenaState]);

  const choices = (
    <Choices
      selectedChoiceNumber={selectedChoiceNumber}
      isLocked={isLocked}
      onSelect={onSelect}
    />
  );

  return (
    <ArenaFrame>
      {scene ? (
        // 캔버스를 쓸 수 없는 키보드·스크린리더 사용자용
        // 보이지 않는 글자 때문에 웹 글꼴을 받지 않게 한다
        <div className="sr-only [&_button]:font-sans">{choices}</div>
      ) : (
        <div className="pointer-events-auto mx-auto flex h-full max-w-xl flex-col px-4 pb-2">
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <PlayerField />
          </div>
          <div className="grid auto-rows-fr grid-cols-2 gap-2">{choices}</div>
        </div>
      )}
      {children}
    </ArenaFrame>
  );
}
