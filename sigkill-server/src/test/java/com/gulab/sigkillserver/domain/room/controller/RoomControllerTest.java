package com.gulab.sigkillserver.domain.room.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.gulab.sigkillserver.common.exception.CustomException;
import com.gulab.sigkillserver.domain.room.dto.rest.request.RoomCreateRequest;
import com.gulab.sigkillserver.domain.room.exception.RoomErrorCode;
import com.gulab.sigkillserver.common.BaseResponse;
import com.gulab.sigkillserver.domain.room.dto.rest.response.RoomEnvelopeResponse;
import com.gulab.sigkillserver.domain.room.dto.shared.RoomInfoResponse;
import com.gulab.sigkillserver.domain.room.model.RoomStatus;
import com.gulab.sigkillserver.domain.room.service.PendingRoomJoinOrchestrator;
import com.gulab.sigkillserver.domain.room.service.RoomExitCoordinator;
import com.gulab.sigkillserver.domain.room.service.RoomService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;

class RoomControllerTest {

    private static final Long USER_ID = 1L;
    private static final String ROOM_ID = "1234";

    private RoomService roomService;
    private PendingRoomJoinOrchestrator pendingRoomJoinOrchestrator;
    private RoomExitCoordinator roomExitCoordinator;
    private RoomController roomController;

    @BeforeEach
    void setup() {
        roomService = mock(RoomService.class);
        pendingRoomJoinOrchestrator = mock(PendingRoomJoinOrchestrator.class);
        roomExitCoordinator = mock(RoomExitCoordinator.class);
        roomController = new RoomController(roomService, pendingRoomJoinOrchestrator, roomExitCoordinator);
    }

    @Test
    void fresh_join이면_pending_timeout을_스케줄한다() {
        // given
        RoomInfoResponse roomInfoResponse = new RoomInfoResponse(ROOM_ID, "테스트 방", USER_ID, 6, RoomStatus.WAITING);
        when(roomService.joinRoom(ROOM_ID, USER_ID)).thenReturn(
                new RoomService.JoinRoomResult(roomInfoResponse, true)
        );

        // when
        BaseResponse<RoomEnvelopeResponse> response = roomController.join(USER_ID, ROOM_ID);

        // then
        assertThat(response.result().room()).isEqualTo(roomInfoResponse);
        verify(pendingRoomJoinOrchestrator).schedulePendingJoinTimeout(ROOM_ID, USER_ID);
    }

    @Test
    void replay_join이면_pending_timeout을_다시_스케줄하지_않는다() {
        // given
        RoomInfoResponse roomInfoResponse = new RoomInfoResponse(ROOM_ID, "테스트 방", USER_ID, 6, RoomStatus.WAITING);
        when(roomService.joinRoom(ROOM_ID, USER_ID)).thenReturn(
                new RoomService.JoinRoomResult(roomInfoResponse, false)
        );

        // when
        BaseResponse<RoomEnvelopeResponse> response = roomController.join(USER_ID, ROOM_ID);

        // then
        assertThat(response.result().room()).isEqualTo(roomInfoResponse);
        verifyNoInteractions(pendingRoomJoinOrchestrator);
    }

    @Test
    void 방에_입장하기_전에_떠난_방을_먼저_정리한다() {
        // given
        RoomInfoResponse roomInfoResponse = new RoomInfoResponse(ROOM_ID, "테스트 방", USER_ID, 6, RoomStatus.WAITING);
        when(roomService.joinRoom(ROOM_ID, USER_ID)).thenReturn(
                new RoomService.JoinRoomResult(roomInfoResponse, true)
        );

        // when
        roomController.join(USER_ID, ROOM_ID);

        // then
        InOrder inOrder = inOrder(roomExitCoordinator, roomService);
        inOrder.verify(roomExitCoordinator).leavePreviousRoom(USER_ID, ROOM_ID);
        inOrder.verify(roomService).joinRoom(ROOM_ID, USER_ID);
    }

    @Test
    void 들어갈_수_없는_방이면_원래_있던_방에서_내보내지_않는다() {
        // given
        doThrow(new CustomException(RoomErrorCode.ROOM_FULL)).when(roomService).validateRoomJoinable(ROOM_ID, USER_ID);

        // when & then
        assertThatThrownBy(() -> roomController.join(USER_ID, ROOM_ID)).isInstanceOf(CustomException.class);
        verifyNoInteractions(roomExitCoordinator);
    }

    @Test
    void 만들_수_없는_방이면_원래_있던_방에서_내보내지_않는다() {
        // given
        doThrow(new CustomException(RoomErrorCode.ROOM_TITLE_INVALID))
                .when(roomService).validateRoomCreatable("긴 제목", 6);

        // when & then
        assertThatThrownBy(() -> roomController.createRoom(USER_ID, new RoomCreateRequest("긴 제목", 6)))
                .isInstanceOf(CustomException.class);
        verifyNoInteractions(roomExitCoordinator);
    }
}
